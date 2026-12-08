import type { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import {
  APPLICATION_STATUSES,
  createApplication,
  findApplicationById,
  listApplicationsByCandidate,
  listApplicationsByJob,
  updateApplicationStatus,
} from "../db/applications.js";
import { findJobById } from "../db/jobs.js";
import { isUniqueViolation } from "../db/sql.js";
import { type Authenticate, requireRole } from "./auth.js";
import { ApiError } from "./errors.js";
import { ownedJob } from "./jobs.js";
import { checkApplicationTransition } from "./rules.js";
import { fields, id, oneOf, text } from "./validation.js";

export function applicationRoutes(db: DatabaseSync, authenticate: Authenticate): Router {
  const router = Router();

  router.post("/jobs/:id/applications", (request, response) => {
    const user = requireRole(authenticate, request, "candidate");
    const job = findJobById(db, id(request.params.id));

    if (job?.status !== "published") {
      throw new ApiError(404, "Job not found");
    }

    const input = fields(request.body, ["coverLetter"]);
    const coverLetter = text(input.coverLetter, "coverLetter", 5_000);

    try {
      const application = createApplication(db, { jobId: job.id, candidateId: user.id, coverLetter });
      response.status(201).json({ application });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(409, "You have already applied to this job");
      }

      throw error;
    }
  });

  router.get("/applications", (request, response) => {
    const user = requireRole(authenticate, request, "candidate");

    response.json({ applications: listApplicationsByCandidate(db, user.id) });
  });

  router.get("/jobs/:id/applications", (request, response) => {
    const user = requireRole(authenticate, request, "recruiter");
    const job = ownedJob(db, id(request.params.id), user.id);

    response.json({ applications: listApplicationsByJob(db, job.id) });
  });

  router.patch("/applications/:id", (request, response) => {
    const user = requireRole(authenticate, request, "recruiter");
    const application = findApplicationById(db, id(request.params.id));

    if (!application || findJobById(db, application.jobId)?.recruiterId !== user.id) {
      throw new ApiError(404, "Application not found");
    }

    const status = oneOf(fields(request.body, ["status"]).status, "status", APPLICATION_STATUSES);
    checkApplicationTransition(application.status, status);

    response.json({ application: updateApplicationStatus(db, application.id, status) });
  });

  return router;
}
