import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { startTestMongo, type TestMongoHandle } from "./helpers/mongo";

let mongoHandle: TestMongoHandle;
let conn: mongoose.Connection;

const billSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    number: { type: Number, required: true },
    totalPaise: { type: Number, required: true },
    status: { type: String, enum: ["open", "paid"], required: true },
  },
  { timestamps: true },
);
billSchema.index({ restaurantId: 1, number: 1 }, { unique: true });

const enrollmentSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    customerId: { type: Schema.Types.ObjectId, required: true },
    status: { type: String, enum: ["active", "completed", "expired"], required: true },
    spendPaise: { type: Number, required: true },
    visits: [{ billId: Schema.Types.ObjectId, paidPaise: Number }],
  },
  { timestamps: true },
);
enrollmentSchema.index(
  { restaurantId: 1, customerId: 1 },
  { unique: true, partialFilterExpression: { status: "active" } },
);

const customerSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    phone: { type: String, required: true },
    paidCount: { type: Number, required: true, default: 0 },
    spendPaise: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);
customerSchema.index({ restaurantId: 1, phone: 1 }, { unique: true });

type BillDoc = InferSchemaType<typeof billSchema>;
type EnrollmentDoc = InferSchemaType<typeof enrollmentSchema>;
type CustomerDoc = InferSchemaType<typeof customerSchema>;

describe("T0: multi-document transaction proof (replica set)", () => {
  let Bill: mongoose.Model<BillDoc>;
  let Enrollment: mongoose.Model<EnrollmentDoc>;
  let Customer: mongoose.Model<CustomerDoc>;

  beforeAll(async () => {
    mongoHandle = await startTestMongo("t0_tx_proof");
    conn = await mongoose.createConnection(mongoHandle.uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10_000,
    }).asPromise();
    await conn.dropDatabase();

    Bill = conn.model<BillDoc>("T0Bill", billSchema);
    Enrollment = conn.model<EnrollmentDoc>("T0Enrollment", enrollmentSchema);
    Customer = conn.model<CustomerDoc>("T0Customer", customerSchema);
    await Promise.all([Bill.syncIndexes(), Enrollment.syncIndexes(), Customer.syncIndexes()]);
  });

  afterAll(async () => {
    if (conn) {
      await conn.dropDatabase();
      await conn.close();
    }
    if (mongoHandle) await mongoHandle.stop();
  });

  it("commits bill payment, customer counters, and enrollment atomically", async () => {
    const restaurantId = new mongoose.Types.ObjectId();
    const customer = await Customer.create({
      restaurantId,
      phone: "+919876543210",
      paidCount: 0,
      spendPaise: 0,
    });
    const bill = await Bill.create({
      restaurantId,
      number: 1,
      totalPaise: 45000,
      status: "open",
    });

    const session = await conn.startSession();
    try {
      await session.withTransaction(async () => {
        const updated = await Bill.findOneAndUpdate(
          { _id: bill._id, restaurantId, status: "open" },
          { $set: { status: "paid" } },
          { returnDocument: "after", session },
        );
        if (!updated) throw new Error("Bill not open");

        await Enrollment.create(
          [
            {
              restaurantId,
              customerId: customer._id,
              status: "active",
              spendPaise: updated.totalPaise,
              visits: [{ billId: updated._id, paidPaise: updated.totalPaise }],
            },
          ],
          { session },
        );

        await Customer.updateOne(
          { _id: customer._id, restaurantId },
          { $inc: { paidCount: 1, spendPaise: updated.totalPaise } },
          { session },
        );
      });
    } finally {
      await session.endSession();
    }

    const savedBill = await Bill.findById(bill._id).lean();
    const savedCustomer = await Customer.findById(customer._id).lean();
    const savedEnrollments = await Enrollment.find({ restaurantId, customerId: customer._id }).lean();

    expect(savedBill?.status).toBe("paid");
    expect(savedCustomer?.paidCount).toBe(1);
    expect(savedCustomer?.spendPaise).toBe(45000);
    expect(savedEnrollments).toHaveLength(1);
  });

  it("rolls back all writes when an error is thrown inside the transaction", async () => {
    const restaurantId = new mongoose.Types.ObjectId();
    const customer = await Customer.create({
      restaurantId,
      phone: "+919876500000",
      paidCount: 0,
      spendPaise: 0,
    });
    const bill = await Bill.create({
      restaurantId,
      number: 2,
      totalPaise: 25000,
      status: "open",
    });

    const session = await conn.startSession();
    try {
      await expect(
        session.withTransaction(async () => {
          await Bill.updateOne({ _id: bill._id, restaurantId }, { $set: { status: "paid" } }, { session });
          await Customer.updateOne(
            { _id: customer._id, restaurantId },
            { $inc: { paidCount: 1, spendPaise: 25000 } },
            { session },
          );
          throw new Error("Simulated failure after partial write");
        }),
      ).rejects.toThrow("Simulated failure after partial write");
    } finally {
      await session.endSession();
    }

    const savedBill = await Bill.findById(bill._id).lean();
    const savedCustomer = await Customer.findById(customer._id).lean();
    expect(savedBill?.status).toBe("open");
    expect(savedCustomer?.paidCount).toBe(0);
    expect(savedCustomer?.spendPaise).toBe(0);
  });

  it("prevents duplicate active enrollments via partial unique index under concurrency", async () => {
    const restaurantId = new mongoose.Types.ObjectId();
    const customerId = new mongoose.Types.ObjectId();

    const attemptCreate = async (num: number) => {
      const session = await conn.startSession();
      try {
        await session.withTransaction(async () => {
          await Enrollment.create(
            [
              {
                restaurantId,
                customerId,
                status: "active",
                spendPaise: num * 1000,
                visits: [],
              },
            ],
            { session },
          );
        });
        return "created";
      } catch {
        return "conflict";
      } finally {
        await session.endSession();
      }
    };

    const results = await Promise.all([attemptCreate(1), attemptCreate(2)]);
    expect(results.filter((r) => r === "created")).toHaveLength(1);
    expect(results.filter((r) => r === "conflict")).toHaveLength(1);

    const count = await Enrollment.countDocuments({ restaurantId, customerId, status: "active" });
    expect(count).toBe(1);
  });
});
