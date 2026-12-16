/**
 * Creates the schema and loads demo data: accounts for every role, categories,
 * skills, jobs in every status (and one past its deadline), and applications in
 * different stages with notes. Refuses to touch a database that has accounts.
 */
import { loadConfig } from "../config.js";
import { STAGES, type Stage } from "../db/applications.js";
import { initDatabase } from "../db/database.js";
import { updateJob, type EmploymentType, type Workplace } from "../db/jobs.js";
import { listUsers, type UserRole } from "../db/users.js";
import { chooseSkills, createAccount } from "../services/accounts.js";
import { apply, moveApplication, withdraw, writeNote } from "../services/applications.js";
import { addEntry } from "../services/catalog.js";
import { addJob, changeJob } from "../services/jobs.js";

const PASSWORD = process.env.DEMO_PASSWORD ?? "demo-password";

const CATEGORIES = ["Software Development", "Data", "Design", "Operations"];
const SKILLS = [
  "TypeScript", "Angular", "Node.js", "SQL", "Docker",
  "Kubernetes", "Python", "Figma", "Testing", "Communication",
];

type Recruiter = "rachel" | "marcus" | "dana" | "omar" | "lena";

const COMPANIES: Record<Recruiter, string> = {
  rachel: "Northwind Labs",
  marcus: "Blue Harbor",
  dana: "Silk Road Digital",
  omar: "Cedar Systems",
  lena: "Lumen Studio",
};

const ACCOUNTS: [email: string, name: string, role: UserRole, skills: string[]][] = [
  ["admin@example.com", "Ada Admin", "admin", []],
  ["rachel@example.com", "Rachel Kim", "recruiter", []],
  ["marcus@example.com", "Marcus Bell", "recruiter", []],
  ["alex@example.com", "Alex Morgan", "candidate", ["TypeScript", "Angular", "Testing"]],
  ["sofia@example.com", "Sofia Rossi", "candidate", ["Figma", "Communication", "Angular"]],
  ["timur@example.com", "Timur Aliev", "candidate", ["Node.js", "SQL", "TypeScript", "Docker"]],
  ["priya@example.com", "Priya Nair", "candidate", ["Docker", "Kubernetes", "Python"]],
  ["jonas@example.com", "Jonas Weber", "candidate", ["SQL", "Python"]],
  ["malika@example.com", "Malika Yusupova", "candidate", ["Testing", "Communication"]],
  ["admin2@example.com", "Grace Admin", "admin", []],
  ["dana@example.com", "Dana Novak", "recruiter", []],
  ["omar@example.com", "Omar Haddad", "recruiter", []],
  ["lena@example.com", "Lena Hoffmann", "recruiter", []],
  ["noah@example.com", "Noah Fischer", "candidate", ["TypeScript", "Node.js"]],
  ["aziza@example.com", "Aziza Karimova", "candidate", ["Figma", "Communication"]],
  ["diego@example.com", "Diego Alvarez", "candidate", ["Docker", "Kubernetes"]],
  ["mei@example.com", "Mei Chen", "candidate", ["Python", "SQL"]],
  ["kamola@example.com", "Kamola Rashidova", "candidate", ["Testing", "TypeScript"]],
  ["liam@example.com", "Liam O'Connor", "candidate", ["Angular", "TypeScript"]],
  ["farrukh@example.com", "Farrukh Nazarov", "candidate", ["Node.js", "Docker"]],
  ["elena@example.com", "Elena Petrova", "candidate", ["SQL", "Communication"]],
  ["yusuf@example.com", "Yusuf Demir", "candidate", ["Kubernetes", "Testing"]],
  ["hana@example.com", "Hana Suzuki", "candidate", ["Figma", "Angular"]],
  ["bekzod@example.com", "Bekzod Ergashev", "candidate", ["Python", "Docker"]],
  ["chloe@example.com", "Chloe Martin", "candidate", ["Communication", "Testing"]],
  ["arjun@example.com", "Arjun Mehta", "candidate", ["SQL", "Node.js"]],
  ["nilufar@example.com", "Nilufar Saidova", "candidate", ["Python", "Figma"]],
];

interface DemoJob {
  title: string;
  recruiter: Recruiter;
  category: number;
  location: string;
  workplace: Workplace;
  type: EmploymentType;
  salary: [number, number] | [];
  /** Days from today to the deadline; negative is in the past. */
  days: number;
  status: "draft" | "published" | "closed";
  skills: string[];
}

const job = (
  title: string,
  recruiter: DemoJob["recruiter"],
  category: number,
  location: string,
  workplace: Workplace,
  type: EmploymentType,
  salary: DemoJob["salary"],
  days: number,
  skills: string[],
  status: DemoJob["status"] = "published",
): DemoJob => ({ title, recruiter, category, location, workplace, type, salary, days, skills, status });

const JOBS: DemoJob[] = [
  job("Frontend Developer", "rachel", 0, "Warsaw, Poland", "hybrid", "full_time", [18000, 26000], 60, ["TypeScript", "Angular", "Testing"]),
  job("Backend Developer", "rachel", 0, "Warsaw, Poland", "on_site", "full_time", [20000, 30000], 45, ["Node.js", "SQL", "TypeScript"]),
  job("QA Intern", "dana", 0, "Wrocław, Poland", "on_site", "internship", [], 30, ["Testing"]),
  job("UI/UX Designer", "dana", 2, "Kraków, Poland", "hybrid", "part_time", [10000, 14000], 75, ["Figma", "Communication"]),
  job("DevOps Engineer", "marcus", 3, "Berlin, Germany", "remote", "full_time", [60000, 75000], 90, ["Docker", "Kubernetes"]),
  job("Data Analyst", "marcus", 1, "Gdańsk, Poland", "hybrid", "contract", [45000, 55000], 40, ["SQL", "Python"]),
  job("Support Engineer", "omar", 3, "Remote, Europe", "remote", "part_time", [9000, 12000], 50, ["Communication"]),
  job("Data Engineer", "omar", 1, "Amsterdam, Netherlands", "remote", "full_time", [55000, 70000], -7, ["SQL", "Python", "Docker"]),
  job("Mobile Developer", "marcus", 0, "Remote, Europe", "remote", "contract", [50000, 65000], 20, ["TypeScript"], "closed"),
  job("Security Engineer", "rachel", 3, "Kraków, Poland", "hybrid", "full_time", [30000, 40000], 60, ["Docker"], "draft"),
  job("Cloud Support Intern", "omar", 3, "Poznań, Poland", "hybrid", "internship", [6000, 9000], 70, ["Docker", "Communication"]),
  job("Data Science Intern", "lena", 1, "Remote, Poland", "remote", "internship", [7000, 10000], 80, ["Python", "SQL"]),
  job("Graphic Designer", "lena", 2, "Prague, Czechia", "on_site", "full_time", [12000, 18000], 65, ["Figma"]),
];

/** Candidate, job title, the stage reached, and an optional note or withdrawal. */
const APPLICATIONS: [candidate: string, job: string, stage: Stage, note?: string, withdrawn?: boolean][] = [
  ["alex", "Frontend Developer", "interview", "Strong portfolio. Interview booked."],
  ["alex", "Mobile Developer", "rejected", "No mobile experience yet."],
  ["alex", "QA Intern", "new"],
  ["sofia", "UI/UX Designer", "hired", "Accepted the offer."],
  ["sofia", "Frontend Developer", "screening", "Check Angular depth."],
  ["timur", "Backend Developer", "offer", "Excellent system design. Offer sent."],
  ["timur", "Data Engineer", "screening"],
  ["timur", "Frontend Developer", "new"],
  ["priya", "DevOps Engineer", "interview", "Runs a home cluster; ask about upgrades."],
  ["priya", "Data Engineer", "rejected", "Needs more SQL."],
  ["priya", "Support Engineer", "new", undefined, true],
  ["jonas", "Data Analyst", "interview", "Send the case study."],
  ["jonas", "Data Engineer", "new"],
  ["jonas", "Backend Developer", "rejected"],
  ["malika", "QA Intern", "screening", "Available from March."],
  ["malika", "Support Engineer", "new"],
  ["noah", "Backend Developer", "screening"],
  ["aziza", "UI/UX Designer", "interview"],
  ["diego", "DevOps Engineer", "offer"],
  ["mei", "Data Science Intern", "interview"],
  ["kamola", "QA Intern", "new"],
  ["liam", "Frontend Developer", "new"],
  ["farrukh", "Cloud Support Intern", "screening"],
  ["elena", "Data Analyst", "new"],
  ["yusuf", "Cloud Support Intern", "new"],
  ["hana", "Graphic Designer", "screening"],
  ["bekzod", "Data Science Intern", "new"],
  ["chloe", "Support Engineer", "hired"],
  ["arjun", "Backend Developer", "new"],
  ["nilufar", "Graphic Designer", "new"],
  ["nilufar", "Data Science Intern", "screening"],
];

function day(offset: number): string {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
}

function required<T>(map: Map<string, T>, key: string): T {
  const value = map.get(key);

  if (value === undefined) {
    throw new Error(`Demo data refers to unknown "${key}"`);
  }

  return value;
}

const db = initDatabase(loadConfig().dbPath);

try {
  if (listUsers(db).length > 0) {
    throw new Error("This database already has accounts; demo data is loaded only into an empty one.");
  }

  const categories = CATEGORIES.map((name) => addEntry(db, "categories", name).id);
  const skills = new Map(SKILLS.map((name) => [name, addEntry(db, "skills", name).id]));
  const users = new Map<string, number>();

  for (const [email, name, role, own] of ACCOUNTS) {
    const user = await createAccount(db, { email, name, role, password: PASSWORD });
    users.set(email.split("@")[0] ?? email, user.id);
    chooseSkills(db, user.id, own.map((skill) => required(skills, skill)));
  }

  const jobs = new Map<string, { id: number; recruiterId: number; demo: DemoJob }>();

  for (const demo of JOBS) {
    const recruiterId = required(users, demo.recruiter);
    const created = addJob(
      db,
      {
        recruiterId,
        categoryId: categories[demo.category] ?? 0,
        title: demo.title,
        company: COMPANIES[demo.recruiter],
        location: demo.location,
        workplace: demo.workplace,
        employmentType: demo.type,
        description: `We are looking for a ${demo.title} to join our team in ${demo.location}.`,
        salaryMin: demo.salary[0] ?? null,
        salaryMax: demo.salary[1] ?? null,
        deadline: day(Math.max(demo.days, 30)),
        status: demo.status === "draft" ? "draft" : "published",
      },
      demo.skills.map((skill) => required(skills, skill)),
    );

    if (!created) {
      throw new Error("A demo job was not saved");
    }

    jobs.set(demo.title, { id: created.id, recruiterId, demo });
  }

  for (const [candidate, title, stage, note, withdrawn] of APPLICATIONS) {
    const target = required(jobs, title);
    const candidateId = required(users, candidate);
    let application = apply(db, target.id, candidateId, `I would like to join as ${title}.`);
    // Rejected candidates get one screening first; the others pass every stage up to theirs.
    const path: readonly Stage[] =
      stage === "rejected" ? ["screening", "rejected"] : STAGES.slice(1, STAGES.indexOf(stage) + 1);

    for (const next of path) {
      application = moveApplication(db, application, next, target.recruiterId) ?? application;
    }

    if (note) {
      writeNote(db, application, target.recruiterId, note);
    }

    if (withdrawn) {
      withdraw(db, application.id, candidateId);
    }
  }

  // Close and expire jobs last, as if time had passed since people applied.
  for (const { id, demo } of jobs.values()) {
    if (demo.days < 0) {
      updateJob(db, id, { deadline: day(demo.days) });
    } else if (demo.status === "closed") {
      const current = updateJob(db, id, {});

      if (current) {
        changeJob(db, current, { status: "closed" }, undefined);
      }
    }
  }

  console.info(`Demo data is ready. Password for every account: ${PASSWORD}`);

  for (const [email, , role] of ACCOUNTS) {
    console.info(`  ${role.padEnd(10)} ${email}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  db.close();
}
