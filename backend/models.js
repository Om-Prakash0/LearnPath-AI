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
      gamification: {
        xp: { type: Number, default: 0 },
        badges: [{ type: String }],
        streak: { type: Number, default: 1 },
        lastActiveDate: { type: Date, default: Date.now },
      },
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
      careerGoal: String,
      isRemedial: { type: Boolean, default: false },
      version: { type: Number, default: 1 },
    },
    { timestamps: true },
  ),
);

export const Certification = model(
  "Certification",
  new Schema(
    {
      title: { type: String, required: true },
      provider: String,
      level: {
        type: String,
        enum: ["Beginner", "Intermediate", "Advanced"],
        default: "Beginner",
      },
      cost: { type: String, default: "Free" },
      skills: [String],
      careerGoal: String,
      duration: String,
      url: String,
    },
    { timestamps: true },
  ),
);

export const Project = model(
  "Project",
  new Schema(
    {
      title: { type: String, required: true },
      description: String,
      difficulty: {
        type: String,
        enum: ["Beginner", "Intermediate", "Advanced"],
        default: "Beginner",
      },
      skills: [String],
      careerGoal: String,
      estimatedHours: Number,
      deliverables: [String],
      repoTemplateUrl: String,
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
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    course: { type: Schema.Types.ObjectId, ref: "Course" },
    itemType: {
      type: String,
      enum: ["course", "certification", "project"],
      default: "course",
    },
    itemId: { type: Schema.Types.ObjectId },
    status: {
      type: String,
      enum: ["In Progress", "Completed"],
      default: "In Progress",
    },
  },
  { timestamps: true },
);
progressSchema.index({ user: 1, course: 1, itemId: 1 }, { unique: true, sparse: true });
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

const pathSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetRole: String,
    courses: [Schema.Types.ObjectId],
    stages: [
      {
        stageNumber: Number,
        title: String,
        outcome: String,
        estimatedTime: String,
        prerequisites: [String],
        skills: [String],
        courses: [{ type: Schema.Types.ObjectId, ref: "Course" }],
        certifications: [{ type: Schema.Types.ObjectId, ref: "Certification" }],
        projects: [{ type: Schema.Types.ObjectId, ref: "Project" }],
      },
    ],
    status: {
      type: String,
      enum: ["Active", "Archived"],
      default: "Active",
    },
    notifications: [
      {
        message: String,
        createdAt: { type: Date, default: Date.now },
        read: { type: Boolean, default: false },
      },
    ],
  },
  { timestamps: true },
);
pathSchema.index(
  { user: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: "Active" } },
);
export const Path = model("Path", pathSchema);

export const WeightConfig = model(
  "WeightConfig",
  new Schema(
    {
      skills: { type: Number, default: 30 },
      interests: { type: Number, default: 25 },
      careerGoal: { type: Number, default: 25 },
      difficulty: { type: Number, default: 10 },
      time: { type: Number, default: 10 },
    },
    { timestamps: true },
  ),
);