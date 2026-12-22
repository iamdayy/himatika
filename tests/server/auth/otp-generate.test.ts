import { beforeEach, describe, expect, it, vi } from "vitest";

const mockMemberFindOne = vi.fn();
const mockUserFindOne = vi.fn();
const mockOTPFindOne = vi.fn();
const mockOTPFindOneAndUpdate = vi.fn();
const mockOTPUpdateOne = vi.fn();
const mockOTPDeleteOne = vi.fn();
const mockSendEmail = vi.fn();

vi.mock("../../../server/models/MemberModel", () => ({
  MemberModel: { findOne: (...args: unknown[]) => mockMemberFindOne(...args) },
}));
vi.mock("../../../server/models/UserModel", () => ({
  UserModel: { findOne: (...args: unknown[]) => mockUserFindOne(...args) },
}));
vi.mock("../../../server/models/OTPModel", () => ({
  OTPModel: {
    findOne: (...args: unknown[]) => mockOTPFindOne(...args),
    findOneAndUpdate: (...args: unknown[]) => mockOTPFindOneAndUpdate(...args),
    updateOne: (...args: unknown[]) => mockOTPUpdateOne(...args),
    deleteOne: (...args: unknown[]) => mockOTPDeleteOne(...args),
  },
}));
vi.mock("../../../server/models/ConfigModel", () => ({
  ConfigModel: {
    find: () => ({ select: async () => [{ name: "Test" }] }),
  },
}));
vi.mock("../../../server/utils/mailTemplate", () => ({
  default: class {
    render() {
      return "<html />";
    }
  },
}));
vi.mock("../../../server/utils/mailer", () => ({
  sendEmail: (...args: unknown[]) => mockSendEmail(...args),
}));
vi.mock("../../../server/utils/whatsapp", () => ({
  sendWhatsappMessage: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("otp-generator", () => ({
  default: { generate: vi.fn(() => "NEW123") },
}));

const mockReadBody = vi.fn();
Object.assign(globalThis, {
  defineEventHandler: (handler: unknown) => handler,
  readBody: mockReadBody,
  createError: (options: {
    statusCode?: number;
    statusMessage?: string;
    data?: unknown;
  }) => Object.assign(new Error(options.statusMessage), options),
  useRuntimeConfig: () => ({
    public: { public_uri: "https://example.test", appname: "Test" },
    resend_from: "noreply@example.test",
  }),
  useTranslationServerMiddleware: async () => (key: string) => key,
});

const body = {
  email: "pending@example.test",
  NIM: 12345,
  type: "Verify Account",
  link: "/register?NIM=12345&email=pending%40example.test",
};

const existingOTP = {
  _id: "otp-id",
  email: body.email,
  NIM: body.NIM,
  code: "OLD123",
  type: body.type,
  expiresAt: new Date(Date.now() + 5 * 60_000),
  lastSentAt: new Date(Date.now() - 61_000),
  deliveryStatus: "failed",
};

describe("OTP generation delivery recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReadBody.mockResolvedValue(body);
    mockMemberFindOne.mockResolvedValue({
      _id: "member-id",
      NIM: body.NIM,
      fullName: "Test Member",
      phone: "",
    });
    mockUserFindOne.mockResolvedValue({
      _id: "user-id",
      pendingEmail: body.email,
      verified: false,
    });
    mockOTPFindOne.mockResolvedValue(null);
    mockOTPFindOneAndUpdate.mockResolvedValue({ _id: "otp-id" });
    mockOTPUpdateOne.mockResolvedValue({ modifiedCount: 1 });
    mockOTPDeleteOne.mockResolvedValue({ deletedCount: 1 });
    mockSendEmail.mockResolvedValue({ data: { id: "email-id" }, error: null });
  });

  const loadHandler = async () =>
    (await import("../../../server/api/otp/generate.post")).default;

  it("uses the same active OTP when retrying an email delivery", async () => {
    mockOTPFindOne.mockResolvedValue(existingOTP);

    const handler = await loadHandler();
    const response = await handler({} as never);

    expect(response.statusCode).toBe(200);
    expect(mockOTPFindOneAndUpdate).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        $set: expect.objectContaining({
          code: "OLD123",
          expiresAt: existingOTP.expiresAt,
        }),
      }),
      expect.any(Object)
    );
    expect(mockSendEmail).toHaveBeenCalledOnce();
  });

  it("keeps a failed delivery retryable and reports its cooldown", async () => {
    mockSendEmail.mockResolvedValue({
      data: null,
      error: { message: "provider unavailable" },
    });

    const handler = await loadHandler();
    await expect(handler({} as never)).rejects.toMatchObject({
      statusCode: 502,
      data: { otpActive: true, deliveryStatus: "failed" },
    });
    expect(mockOTPUpdateOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "otp-id" }),
      { $set: { deliveryStatus: "failed" } }
    );
  });

  it("returns active OTP metadata during the 60-second resend cooldown", async () => {
    mockOTPFindOne.mockResolvedValue({
      ...existingOTP,
      lastSentAt: new Date(),
      deliveryStatus: "sent",
    });

    const handler = await loadHandler();
    await expect(handler({} as never)).rejects.toMatchObject({
      statusCode: 429,
      data: { otpActive: true, deliveryStatus: "sent" },
    });
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mockOTPFindOneAndUpdate).not.toHaveBeenCalled();
  });
});
