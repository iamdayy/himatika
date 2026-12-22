import bcrypt from "bcryptjs";
import mongoose, { Model, Schema, Types } from "mongoose";
import mongooseAutoPopulate from "mongoose-autopopulate";
import { IAgenda, IMember, IOrganizer, IUser } from "~~/types";
import { IUserSchema } from "~~/types/ISchemas";
import { AgendaModel } from "./AgendaModel";
import { AspirationModel } from "./AspirationModel";
import { DocModel } from "./DocModel";
import "./GuestModel";
import OrganizerModel from "./OrganizerModel";
import { PointModel } from "./PointModel";
import { ProjectModel } from "./ProjectModel";

/**
 * Interface for user methods
 */
interface IUserMethods {
  /**
   * Verifies the provided password against the stored hashed password
   * @param fromBody - The password to verify
   * @param fromDb - The hashed password stored in the database
   * @returns A promise that resolves to a boolean indicating whether the password is correct
   */
  verifyPassword: (fromBody: string, fromDb: string) => Promise<boolean>;
}

/**
 * Mongoose model type for User
 */
type IUserModel = Model<IUser, {}, IUserMethods>;

/**
 * Mongoose schema for User
 */
const userSchema = new Schema<IUserSchema, IUserModel, IUserMethods>(
  {
    username: {
      type: String,
      required: true,
      unique: true,
    },
    password: {
      type: String,
      required: true,
    },
    token: {
      type: String,
    },
    key: {
      type: String,
    },
    verified: {
      type: Boolean,
      default: false,
    },
    pendingEmail: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    member: {
      type: Types.ObjectId,
      ref: "Member",
      unique: true,
      sparse: true,
      autopopulate: {
        match: {
          status: "active",
        },
        populate: [
          {
            path: "projects",
            model: ProjectModel,
          },
          {
            path: "participantsData",
            populate: {
              path: "agendaId",
              select: "title date at description configuration participants -_id",
              transform: (doc: IAgenda) => doc ? ({
                title: doc.title,
                date: doc.date,
                at: doc.at,
                description: doc.description,
                configuration: doc.configuration,
              }) : null,
            }
          },
          {
            path: "committeesData",
            populate: {
              path: "agendaId",
              select: "title date at description configuration committees -_id",
              transform: (doc: IAgenda) => doc ? ({
                title: doc.title,
                date: doc.date,
                at: doc.at,
                description: doc.description,
                configuration: doc.configuration,
              }) : null,
            }
          },
          {
            path: "aspirations",
            model: AspirationModel,
          },
          {
            path: "manualPoints",
            model: PointModel,
            select: "amount reason date status -_id",
          },
          {
            path: "documents",
            model: DocModel,
          },
          {
            path: "organizersConsiderationBoard",
            model: OrganizerModel,
            transform: (doc: IOrganizer, id: any) => {
              if (doc) {
                return {
                  role: "Consideration Board",
                  period: doc.period,
                };
              }
            },
          },
          {
            path: "organizersDepartmentCoordinator",
            model: OrganizerModel,
            transform: (doc: IOrganizer, id: any) => {
              if (doc) {
                return {
                  role: "Coordinator Department",
                  period: doc.period,
                };
              }
            },
          },
          {
            path: "organizersDailyManagement",
            model: OrganizerModel,
            transform: (doc: IOrganizer, id: any) => {
              if (doc) {
                return {
                  role: doc.dailyManagement.find(
                    (daily) => (daily.member as IMember | null)?.id == id,
                  )?.position,
                  period: doc.period,
                };
              }
            },
          },
          {
            path: "organizersDepartmentMembers",
            model: OrganizerModel,
            transform: (doc: IOrganizer, id: any) => {
              if (doc) {
                return {
                  role: "Member Department",
                  period: doc.period,
                };
              }
            },
          },
          {
            path: "organizersDailyManagementStaff",
            model: OrganizerModel,
            transform: (doc: IOrganizer, id: any) => {
              if (doc) {
                return {
                  role: "Staff Daily Management",
                  period: doc.period,
                };
              }
            },
          },
          {
            path: "organizersDepartmentStaff",
            model: OrganizerModel,
            transform: (doc: IOrganizer, id: any) => {
              if (doc) {
                return {
                  role: "Staff Department",
                  period: doc.period,
                };
              }
            },
          },
        ],
      },
    },
    guest: {
      type: Types.ObjectId,
      ref: "Guest",
      unique: true,
      sparse: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
    },
    toObject: {
      virtuals: true,
      getters: true,
    },
  },
);

/**
 * Pre-save middleware to hash the user's password before saving
 */
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    return;
  } catch (error: any) {
    return error;
  }
});

/**
 * Method to verify the user's password
 */
userSchema.methods.verifyPassword = async (
  fromBody: string,
  fromDb: string,
) => {
  try {
    const isMatch = await bcrypt.compare(fromBody, fromDb);
    return isMatch;
  } catch (error) {
    return false;
  }
};

// Apply the mongooseAutoPopulate plugin to the schema
userSchema.plugin(mongooseAutoPopulate);

/**
 * Populate options for lean and specific user fetching
 */
export const UserPopulateOptions = [
  {
    path: "member",
    populate: [
      { path: 'organizersConsiderationBoard' },
      { path: 'organizersDailyManagement' },
      { path: 'organizersDepartmentCoordinator' },
      { path: 'organizersDepartmentMembers' },
    ],
    select: "NIM fullName avatar email organizer status semester class sex phone",
    options: { autopopulate: false }, 
  },
  {
    path: "guest",
  }
];

/**
 * Mongoose model for User
 */
export const UserModel = mongoose.models.User || mongoose.model("User", userSchema);
