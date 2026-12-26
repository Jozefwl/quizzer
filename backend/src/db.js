import mongoose from 'mongoose';

// Only fields from the schemas may appear in queries.
mongoose.set('strictQuery', 'throw');

/** Connect and make sure the unique indexes exist before the first request. */
export async function connectDb(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export const isDbReady = () => mongoose.connection.readyState === 1;
