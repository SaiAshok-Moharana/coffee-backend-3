import mongoose from "mongoose";
import express from "express";
import { DB_NAME } from "../constants.js";

const app = express();

const connectDB = async () => {
  try{
    const connctionInstance = await mongoose.connect(`${process.env.MONGODB_URI}/${DB_NAME}`);
     console.log(`MONGODB connected !! DB HOST: ${connctionInstance.connection.host}`);
    app.on("error", (err) => {
      console.log("error", err);
      throw err;
    })
  } catch (error) {
      console.log("MOONGODB connection error", error);
      process.exit(1);

  }
}

export default connectDB;