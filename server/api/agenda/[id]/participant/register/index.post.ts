import { Types } from "mongoose";
import { z } from "zod";
import { AgendaModel } from "~~/server/models/AgendaModel";
import Email from "~~/server/utils/mailTemplate";
import { generateQRCode } from "~~/server/utils/qrcode";
import { IAgenda, IUser } from "~~/types";
import { IAgendaRegisterResponse, IError } from "~~/types/IResponse";

/**
 * Sends a confirmation email to the user after successful registration for an agenda.
 * The email includes a QR code for the participant to use for check-in or verification.
 *
 * @param agenda - The agenda object for which the user has registered.
 * @param participantId - The unique ID generated for the new participant.
 * @param name - The name of the recipient.
 * @param email - The email address of the recipient.
 */
async function sendConfirmationEmail(
  agenda: IAgenda,
  participantId: Types.ObjectId,
  name: string,
  email: string,
) {
  const config = useRuntimeConfig();
  const sender = {
    email: config.resend_from,
    name: "Administrator",
  };

  const qrCodeDataUrl = await generateQRCode(participantId.toString());
  const newMail = new Email({
    recipientName: name,
    emailTitle: `Pendaftaran Agenda ${agenda.title} Berhasil!`,
    heroTitle: `Selamat, Anda Terdaftar!`,
    heroSubtitle: `Anda telah berhasil terdaftar dalam agenda "${agenda.title}". Kami sangat senang Anda bergabung!`,
    heroButtonLink: `${config.public.public_uri}/agendas/${agenda._id}/participant/?participantId=${participantId}`,
    heroButtonText: "Lihat Detail Pendaftaran",
    contentTitle1: "Detail Pendaftaran Anda",
    contentParagraph1: `Berikut adalah QR Code unik Anda untuk agenda "${agenda.title}". Mohon simpan dan tunjukkan QR Code ini saat registrasi ulang di lokasi acara.`,
    contentParagraph2:
      "Anda juga dapat melihat detail pendaftaran Anda kapan saja dengan mengklik tombol di bawah ini.",
    contentTitle2: "Butuh Bantuan?",
    contentListItems: [],
    ctaTitle: "Ada Pertanyaan?",
    ctaSubtitle:
      "Jangan ragu untuk menghubungi kami jika Anda memerlukan bantuan.",
    ctaButtonLink: `${config.public.public_uri}/#contacts`,
    ctaButtonText: "Hubungi Kami",
    qrCodeDataUrl: qrCodeDataUrl,
  });

  await sendEmail(
    sender,
    email,
    "Agenda Registration Confirmation",
    newMail.render(),
    "agenda-registration",
  );
}

export default defineEventHandler(
  async (ev): Promise<IAgendaRegisterResponse | IError> => {
    try {
      const { guest, ticketModelId } = await readBody(ev);
      const { id } = ev.context.params as { id: string };
      const user = ev.context.user;

      // Allow registration if guest data is provided, even without a user context
      if (!user && !guest) {
        throw createError({
          statusCode: 401, // Changed from 400 to 401 for clarity
          statusMessage: "Data sesi tidak valid. Silakan login atau lengkapi data formulir pendaftaran Guest untuk melanjutkan.",
        });
      }

      const agenda = await AgendaModel.findById(id);
      if (!agenda) {
        throw createError({
          statusCode: 404,
          statusMessage: "Acara atau agenda yang Anda tuju tidak ditemukan atau mungkin sudah dihapus.",
        });
      }

      const participantConfig = agenda.configuration?.participant;
      if (user) {
        const canRegister = await agenda.canMeRegisterAsParticipant(user as IUser);
        if (!canRegister) {
          throw createError({
            statusCode: 403,
            statusMessage:
              "Anda tidak memenuhi syarat pendaftaran untuk agenda ini berdasarkan aturan yang ditetapkan oleh panitia.",
          });
        }
      } else {
        // Anonymous guests may register ONLY when the event is explicitly
        // public and the registration window has not closed. The old
        // unconditional bypass is gone.
        if (participantConfig?.canRegister !== "Public") {
          throw createError({
            statusCode: 403,
            statusMessage: "Pendaftaran tanpa akun hanya tersedia untuk agenda publik.",
          });
        }
        const now = new Date();
        const until = participantConfig?.canRegisterUntil;
        if (until?.end && now > new Date(until.end)) {
          throw createError({
            statusCode: 403,
            statusMessage: "Periode pendaftaran untuk agenda ini telah ditutup.",
          });
        }
      }

      const { ParticipantModel } =
        await import("~~/server/models/ParticipantModel");

      const { CommitteeModel } =
        await import("~~/server/models/CommitteeModel");
      const { GuestModel } = await import("~~/server/models/GuestModel");

      let participantId = new Types.ObjectId();
      let email: string = "";
      let name: string = "";

      let newParticipantData: any = {
        _id: participantId,
        agendaId: id,
        ticketModelId: ticketModelId || undefined,
      };

      if (user && user.member) {
        name = user.member.fullName;
        email = user.member.email;

        const isRegisteredCommittee = await CommitteeModel.exists({
          agendaId: id,
          member: user.member._id,
        });
        const isRegisteredParticipant = await ParticipantModel.exists({
          agendaId: id,
          member: user.member._id,
        });

        if (isRegisteredCommittee || isRegisteredParticipant) {
          throw createError({
            statusCode: 409,
            statusMessage: "Anda sudah terdaftar sebagai panitia atau peserta pada agenda ini.",
          });
        }
        // Fresh access tokens minted at signin DO carry member._id now, but
        // tokens issued before that fix do not — an undefined value would be
        // serialized as null and poison the upsert (memberless participant
        // consuming a quota seat). Resolve from NIM whenever necessary.
        if ((user.member as any)._id) {
          newParticipantData.member = (user.member as any)._id;
        } else {
          const { resolveMemberId } = await import("~~/server/utils/agendaAuth");
          const resolved = await resolveMemberId(user);
          if (!resolved) {
            throw createError({
              statusCode: 403,
              statusMessage: "Akun member Anda tidak ditemukan. Silakan hubungi administrator.",
            });
          }
          newParticipantData.member = resolved;
        }

        // Auto update empty member fields
        const { memberUpdate } = await readBody(ev);
        if (memberUpdate) {
            const { MemberModel } = await import("~~/server/models/MemberModel");
            const memberToUpdate = await MemberModel.findById(user.member._id);
            if (memberToUpdate) {
                let updated = false;
                const updatableFields = ['phone', 'class', 'semester', 'prodi', 'instance'];
                for (const field of updatableFields) {
                    if (!memberToUpdate[field as keyof typeof memberToUpdate] && memberUpdate[field]) {
                        (memberToUpdate as any)[field] = memberUpdate[field];
                        updated = true;
                    }
                }
                if (updated) await memberToUpdate.save();
            }
        }
      } else if (user && user.guest) {
        const g = user.guest;
        name = g.fullName;
        email = g.email;

        const isRegisteredParticipant = await ParticipantModel.exists({
          agendaId: id,
          guest: g._id,
        });
        if (isRegisteredParticipant) {
          throw createError({
            statusCode: 409,
            statusMessage: "Email atau data akun Anda sudah pernah digunakan untuk mendaftar pada agenda ini.",
          });
        }
        newParticipantData.guest = g._id;
      } else if (guest) {
        name = String(guest.fullName ?? "").trim();
        email = String(guest.email ?? "").trim().toLowerCase();

        // Validate the guest payload before touching the database.
        const guestSchema = z.object({
          fullName: z.string().trim().min(1),
          email: z.string().email(),
          phone: z.string().trim().min(1),
          instance: z.string().optional(),
          NIM: z.union([z.string(), z.number()]).transform(v => Number(v)).optional(),
          semester: z.union([z.string(), z.number()]).transform(v => Number(v)).optional(),
          class: z.string().optional(),
          prodi: z.string().optional(),
        });
        const parsedGuest = guestSchema.safeParse(guest);
        if (!parsedGuest.success) {
          throw createError({
            statusCode: 400,
            statusMessage: "Data tamu tidak lengkap atau tidak valid.",
            data: parsedGuest.error.format(),
          });
        }

        const { MemberModel } = await import("~~/server/models/MemberModel");
        const existingMember = await MemberModel.findOne({
          email,
        });

        if (existingMember) {
          throw createError({
            statusCode: 409,
            statusMessage:
              "Email ini terdaftar sebagai Mahasiswa (Member). Harap login terlebih dahulu.",
          });
        }

        let existingGuest = await GuestModel.findOne({ email });
        if (existingGuest) {
          const isRegisteredParticipant = await ParticipantModel.exists({
            agendaId: id,
            guest: existingGuest._id,
          });
          if (isRegisteredParticipant) {
            throw createError({
              statusCode: 409,
              statusMessage: "Email ini sudah terdaftar sebagai peserta dalam agenda ini.",
            });
          }
        }

        // Create the guest only after every duplicate check passed, so failed
        // registrations no longer leave orphan guest PII rows behind.
        const guestDoc =
          existingGuest ??
          (await GuestModel.create({
            fullName: parsedGuest.data.fullName,
            email,
            phone: parsedGuest.data.phone,
            instance: parsedGuest.data.instance,
            NIM: parsedGuest.data.NIM,
            prodi: parsedGuest.data.prodi,
            class: parsedGuest.data.class,
            semester: parsedGuest.data.semester,
          }));
        newParticipantData.guest = guestDoc._id;
      } else {
        throw createError({
          statusCode: 400,
          statusMessage:
            "Data pendaftaran tidak valid atau tidak lengkap. Pastikan Anda sudah mengisi seluruh form yang diperlukan.",
        });
      }

      // --- Capacity: atomic seat reservation (quota) ---
      // The old code counted documents then inserted (read-check-write), and
      // `quota` did not even exist on the schema, so capacity was never
      // enforced. Reserve a seat atomically instead; release it if the
      // registration subsequently fails.
      const quota = agenda.quota ?? 0;
      let seatReserved = false;
      if (quota > 0) {
        // Lazy-init the counter for agendas created before seatsTaken existed.
        const currentCount = await ParticipantModel.countDocuments({ agendaId: id });
        await AgendaModel.updateOne(
          { _id: agenda._id, seatsTaken: null as any },
          { $set: { seatsTaken: currentCount } }
        );

        const reservation = await AgendaModel.updateOne(
          { _id: agenda._id, $expr: { $lt: ["$seatsTaken", "$quota"] } },
          { $inc: { seatsTaken: 1 } }
        );
        if (reservation.modifiedCount === 0) {
          throw createError({
            statusCode: 400,
            statusMessage: "Mohon maaf, kuota peserta untuk agenda ini sudah penuh.",
          });
        }
        seatReserved = true;
      }

      try {
        // Strip undefined values — Mongoose/BSON would serialize them as null.
        for (const key of Object.keys(newParticipantData)) {
          if (newParticipantData[key] === undefined) delete newParticipantData[key];
        }

        // Create Participant Record (Atomic Upsert to prevent race conditions)
        const query: any = { agendaId: id };
        if (newParticipantData.member) query.member = newParticipantData.member;
        if (newParticipantData.guest) query.guest = newParticipantData.guest;

        const existingRecord = await ParticipantModel.findOneAndUpdate(
          query,
          { $setOnInsert: newParticipantData },
          { upsert: true, returnDocument: "before" }
        );

        if (existingRecord) {
          throw createError({
            statusCode: 409,
            statusMessage: "Anda sudah terdaftar sebagai peserta pada agenda ini (terdeteksi duplikasi otomatis).",
          });
        }
      } catch (error) {
        if (seatReserved) {
          await AgendaModel.updateOne(
            { _id: agenda._id, seatsTaken: { $gt: 0 } },
            { $inc: { seatsTaken: -1 } }
          ).catch(() => {});
        }
        throw error;
      }

      // Send confirmation email via QStash
      const { Client } = await import("@upstash/qstash");
      const qstashClient = new Client({
        token: process.env.QSTASH_TOKEN || "",
      });

      const config = useRuntimeConfig();
      const webhookUrl = `${config.public.public_uri}/api/webhooks/qstash/email`;

      qstashClient
        .publishJSON({
          url: webhookUrl,
          body: {
            type: "participant-registration",
            agendaTitle: agenda.title,
            agendaId: agenda._id,
            participantId: participantId,
            name: name,
            email: email,
          },
        })
        .catch((e) => console.error("Failed to publish to QStash", e));

      return {
        statusCode: 200,
        statusMessage: `Successfully registered for agenda: ${agenda.title}`,
        data: {
          participantId: participantId,
        },
      };
    } catch (error: any) {
      console.log(error);
      throw createError({
        statusCode: error.statusCode || 500,
        statusMessage:
          error.statusMessage ||
          "Terjadi kendala pada sistem saat memproses pendaftaran Anda. Silakan muat ulang halaman dan coba lagi.",
      });
    }
  },
);
