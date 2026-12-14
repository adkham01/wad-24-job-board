import type { DatabaseSync } from "node:sqlite";
import { Router, type Request } from "express";
import { STAGES } from "../db/applications.js";
import {
  applicantsOf,
  apply,
  detail,
  listApplicationsByCandidate,
  moveApplication,
  openJob,
  receivedApplication,
  withdraw,
  writeNote,
} from "../services/applications.js";
import { managedJob } from "../services/jobs.js";
import { type Authenticate, requireRole } from "./auth.js";
import { fields, id, oneOf, text } from "./validation.js";

export function applicationRoutes(db: DatabaseSync, authenticate: Authenticate): Router {
  const router = Router();
  const candidate = (request: Request) => requireRole(authenticate, request, "candidate");
  const manager = (request: Request) => requireRole(authenticate, request, "recruiter", "admin");

  router.post("/jobs/:id/applications", (request, response) => {
    const user = candidate(request);
    const job = openJob(db, id(request.params.id));
    const coverLetter = text(fields(request.body, ["coverLetter"]).coverLetter, "coverLetter", 5_000);

    response.status(201).json({ application: apply(db, job.id, user.id, coverLetter) });
  });

  router.get("/applications", (request, response) => {
    response.json({ applications: listApplicationsByCandidate(db, candidate(request).id) });
  });

  router.post("/applications/:id/withdraw", (request, response) => {
    const user = candidate(request);

    response.json({ application: withdraw(db, id(request.params.id), user.id) });
  });

  router.get("/jobs/:id/applications", (request, response) => {
    const job = managedJob(db, id(request.params.id), manager(request));

    response.json({ applications: applicantsOf(db, job) });
  });

  // Notes and history: for those who manage the job, never for the candidate.
  router.get("/applications/:id", (request, response) => {
    const application = receivedApplication(db, id(request.params.id), manager(request));

    response.json(detail(db, application));
  });

  router.patch("/applications/:id", (request, response) => {
    const user = manager(request);
    const application = receivedApplication(db, id(request.params.id), user);
    const stage = oneOf(fields(request.body, ["stage"]).stage, "stage", STAGES);

    response.json({ application: moveApplication(db, application, stage, user.id) });
  });

  router.post("/applications/:id/notes", (request, response) => {
    const user = manager(request);
    const application = receivedApplication(db, id(request.params.id), user);
    writeNote(db, application, user.id, text(fields(request.body, ["text"]).text, "text", 2_000));

    response.status(201).json(detail(db, application));
  });

  return router;
}
