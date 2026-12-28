import mongoose from "mongoose";
const { Schema, model } = mongoose;
export const User = model(
  "User",
  new Schema(
    {
      name: String,
      email: { type: String, unique: true, required: true },
      password: { type: String, select: false },
      role: {
        type: String,
        enum: ["learner", "manager", "admin"],
        default: "learner",
      },
      active: { type: Boolean, default: true },
      profile: {
        degree: String,
        major: String,
        university: String,
        graduationYear: Number,
        skills: [String],
        interests: [String],
        targetRole: String,
        pace: String,
        domain: String,
        level: String,
        branch: String,
        year: Number,
        cgpa: Number,
        availableHours: Number,
        learningStyle: String,
      },
      proficiency: { type: Map, of: Number, default: {} },
      resetHash: { type: String, select: false },
      resetUntil: { type: Date, select: false },
    },
    { timestamps: true },
  ),
);
export const Course = model(
  "Course",
  new Schema(
    {
      title: { type: String, required: true },
      description: String,
      category: String,
      difficulty: {
        type: String,
        enum: ["Beginner", "Intermediate", "Advanced"],
      },
      duration: Number,
      skills: [String],
      prerequisites: [String],
      syllabus: [String],
      url: String,
      version: { type: Number, default: 1 },
    },
    { timestamps: true },
  ),
);
export const Quiz = model(
  "Quiz",
  new Schema(
    {
      skill: String,
      title: String,
      questions: [{ text: String, options: [String], answer: Number }],
    },
    { timestamps: true },
  ),
);
export const Result = model(
  "Result",
  new Schema(
    {
      user: Schema.Types.ObjectId,
      quiz: Schema.Types.ObjectId,
      skill: String,
      score: Number,
    },
    { timestamps: true },
  ),
);
const progressSchema = new Schema(
  {
    user: Schema.Types.ObjectId,
    course: Schema.Types.ObjectId,
    status: { type: String, enum: ["In Progress", "Completed"] },
  },
  { timestamps: true },
);
progressSchema.index({ user: 1, course: 1 }, { unique: true });
export const Progress = model("Progress", progressSchema);
const feedbackSchema = new Schema(
  {
    user: Schema.Types.ObjectId,
    course: Schema.Types.ObjectId,
    interaction: { type: String, enum: ["Accepted", "Rejected", "Ignored"] },
    rating: { type: Number, min: 1, max: 5 },
    comment: String,
  },
  { timestamps: true },
);
feedbackSchema.index({ user: 1, course: 1 }, { unique: true });
export const Feedback = model("Feedback", feedbackSchema);
export const Taxonomy = model(
  "Taxonomy",
  new Schema({
    type: { type: String, enum: ["Skill", "Category", "Subject"] },
    name: String,
  }),
);
export const Log = model(
  "Log",
  new Schema({ event: String, detail: String }, { timestamps: true }),
);
export const Path = model(
  "Path",
  new Schema(
    {
      user: { type: Schema.Types.ObjectId, unique: true },
      targetRole: String,
      courses: [Schema.Types.ObjectId],
    },
    { timestamps: true },
  ),
);
