import mongoose, { Types } from "mongoose";
import { z } from "zod";
import { MemberModel } from "~~/server/models/MemberModel";
import { OTPModel } from "~~/server/models/OTPModel";
import { UserModel } from "~~/server/models/UserModel";
import { verifyToken } from "~~/server/utils/TokenHelper";
import { IResponse } from "~~/types/IResponse";

const verifyAccountSchema = z.object({
  email: z.string().email(),
  token: z.string().min(1),
});

export default defineEventHandler(async (event): Promise<IResponse> => {
  const session = await mongoose.startSession();
  try {
    const validation = verifyAccountSchema.safeParse(await readBody(event));
    if (!validation.success) {
      throw createError({
        statusCode: 400,
        statusMessage: "Validasi gagal",
        data: validation.error.format(),
      });
    }

    const { email, token } = validation.data;
    const otp = await OTPModel.findOne({
      email,
      type: "Verify Account",
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });
    if (!otp) {
      throw createError({
        statusCode: 400,
        statusMessage: "Kode OTP tidak ditemukan atau telah kedaluwarsa",
      });
    }

    if (!(await verifyToken(token, email, otp.code, otp.type))) {
      throw createError({ statusCode: 400, statusMessage: "Token tidak valid" });
    }

    const member = await MemberModel.findOne({ NIM: otp.NIM });
    if (!member || member.status !== "free") {
      throw createError({ statusCode: 400, statusMessage: "Anggota tidak dapat didaftarkan" });
    }
    const user = await UserModel.findOne({
      member: member._id,
      pendingEmail: email,
      verified: false,
    });
    if (!user) {
      throw createError({ statusCode: 400, statusMessage: "Pendaftaran OTP tidak lagi aktif" });
    }

    const emailInUse = await MemberModel.exists({
      email,
      _id: { $ne: member._id as Types.ObjectId },
    });
    if (emailInUse) {
      throw createError({ statusCode: 409, statusMessage: "Email sudah terdaftar" });
    }

    await session.withTransaction(async () => {
      const consumed = await OTPModel.findOneAndUpdate(
        {
          _id: otp._id,
          type: "Verify Account",
          usedAt: null,
          expiresAt: { $gt: new Date() },
        },
        { $set: { usedAt: new Date() } },
        { returnDocument: "after", session }
      );
      if (!consumed) {
        throw createError({
          statusCode: 400,
          statusMessage: "Kode OTP sudah digunakan atau kedaluwarsa",
        });
      }

      member.email = email;
      member.status = "active";
      await member.save({ session });

      user.verified = true;
      user.set("pendingEmail", undefined);
      await user.save({ session });
    });

    return {
      statusCode: 200,
      statusMessage: `Pengguna berhasil diverifikasi, selamat datang di keluarga!, ${user.username}`,
    };
  } catch (error: unknown) {
    const httpError = error as {
      statusCode?: number;
      statusMessage?: string;
      data?: unknown;
    };
    throw createError({
      statusCode: httpError.statusCode || 500,
      statusMessage: httpError.statusMessage || "Terjadi Kesalahan Server",
      data: httpError.data,
    });
  } finally {
    await session.endSession();
  }
});
