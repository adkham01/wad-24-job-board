# API reference

Base path `/api`. Requests and responses are JSON. Signing in sets a `session`
cookie (`HttpOnly`, `SameSite=Strict`, 7 days) that later requests send back.
Unknown fields and query parameters are refused. Times are ISO 8601 UTC.

Errors have the form `{ "error": "message" }`:

| Status | Means |
| --- | --- |
| `400` | Invalid input |
| `401` | Sign in required, or wrong email or password |
| `403` | The role is not allowed, or the account is disabled |
| `404` | Not found, or another recruiter's |
| `409` | Conflicts with the current data or status |

The examples come from a database filled by `init-db`. Long lists and texts are
shortened.

## Health

### GET /api/health

Access: anyone.

Response `200`:

```json
{
  "status": "ok"
}
```

## Accounts and profile

### POST /api/auth/register

Access: anyone. `role` is `candidate` or `recruiter`. `password` has 8 to 128 characters, `name` up to 100.

Request:

```json
{
  "email": "new@example.com",
  "password": "demo-password",
  "name": "New Candidate",
  "role": "candidate"
}
```

Response `201`:

```json
{
  "user": {
    "id": 10,
    "email": "new@example.com",
    "name": "New Candidate",
    "role": "candidate",
    "active": true,
    "createdAt": "2026-12-14T17:08:18.405Z"
  }
}
```

### POST /api/auth/login

Access: anyone.

Request:

```json
{
  "email": "new@example.com",
  "password": "demo-password"
}
```

Response `200`:

```json
{
  "user": {
    "id": 10,
    "email": "new@example.com",
    "name": "New Candidate",
    "role": "candidate",
    "active": true,
    "createdAt": "2026-12-14T17:08:18.405Z"
  }
}
```

### GET /api/auth/me

Access: signed in.

Response `200`:

```json
{
  "user": {
    "id": 10,
    "email": "new@example.com",
    "name": "New Candidate",
    "role": "candidate",
    "active": true,
    "createdAt": "2026-12-14T17:08:18.405Z"
  }
}
```

### PATCH /api/auth/me

Access: signed in.

Request:

```json
{
  "name": "Nina Candidate"
}
```

Response `200`:

```json
{
  "user": {
    "id": 10,
    "email": "new@example.com",
    "name": "Nina Candidate",
    "role": "candidate",
    "active": true,
    "createdAt": "2026-12-14T17:08:18.405Z"
  }
}
```

### PUT /api/auth/me/password

Access: signed in. Signs out other sessions.

Request:

```json
{
  "currentPassword": "demo-password",
  "newPassword": "another-password"
}
```

Response `204`, no body.

### PUT /api/auth/me/skills

Access: signed in. Replaces the whole set.

Request:

```json
{
  "skillIds": [
    1,
    2
  ]
}
```

Response `200`:

```json
{
  "skills": [
    {
      "id": 2,
      "name": "Angular"
    }
  ]
}
```

### GET /api/auth/me/skills

Access: signed in.

Response `200`:

```json
{
  "skills": [
    {
      "id": 2,
      "name": "Angular"
    }
  ]
}
```

### POST /api/auth/logout

Access: anyone.

Response `204`, no body.

## Categories and skills

### GET /api/categories

Access: anyone.

Response `200`:

```json
{
  "categories": [
    {
      "id": 2,
      "name": "Data"
    }
  ]
}
```

### POST /api/admin/categories

Access: administrator. `name` is unique, up to 60 characters.

Request:

```json
{
  "name": "Marketing"
}
```

Response `201`:

```json
{
  "entry": {
    "id": 5,
    "name": "Marketing"
  }
}
```

### PATCH /api/admin/categories/:id

Access: administrator.

Request:

```json
{
  "name": "Marketing (new)"
}
```

Response `200`:

```json
{
  "entry": {
    "id": 5,
    "name": "Marketing (new)"
  }
}
```

### DELETE /api/admin/categories/:id

Access: administrator. Refused with `409` while in use.

Response `204`, no body.

### GET /api/skills

Access: anyone.

Response `200`:

```json
{
  "skills": [
    {
      "id": 2,
      "name": "Angular"
    }
  ]
}
```

### POST /api/admin/skills

Access: administrator. `name` is unique, up to 60 characters.

Request:

```json
{
  "name": "Go"
}
```

Response `201`:

```json
{
  "entry": {
    "id": 11,
    "name": "Go"
  }
}
```

### PATCH /api/admin/skills/:id

Access: administrator.

Request:

```json
{
  "name": "Go (new)"
}
```

Response `200`:

```json
{
  "entry": {
    "id": 11,
    "name": "Go (new)"
  }
}
```

### DELETE /api/admin/skills/:id

Access: administrator. Refused with `409` while in use.

Response `204`, no body.

## Users

### GET /api/admin/users

Access: administrator.

Response `200`:

```json
{
  "users": [
    {
      "id": 1,
      "email": "admin@example.com",
      "name": "Ada Admin",
      "role": "admin",
      "active": true,
      "createdAt": "2026-12-14T17:08:17.112Z"
    }
  ]
}
```

### POST /api/admin/users

Access: administrator. `role` may also be `admin`.

Request:

```json
{
  "email": "temp@example.com",
  "password": "demo-password",
  "name": "Temp",
  "role": "recruiter"
}
```

Response `201`:

```json
{
  "user": {
    "id": 11,
    "email": "temp@example.com",
    "name": "Temp",
    "role": "recruiter",
    "active": true,
    "createdAt": "2026-12-14T17:08:18.729Z"
  }
}
```

### PATCH /api/admin/users/:id

Access: administrator. Fields: `role`, `active`. Not your own account.

Request:

```json
{
  "active": false
}
```

Response `200`:

```json
{
  "user": {
    "id": 11,
    "email": "temp@example.com",
    "name": "Temp",
    "role": "recruiter",
    "active": false,
    "createdAt": "2026-12-14T17:08:18.729Z"
  }
}
```

### DELETE /api/admin/users/:id

Access: administrator. Refused with `409` for accounts with jobs, applications, or notes.

Response `204`, no body.

## Jobs

### GET /api/jobs

Access: anyone. Published jobs whose deadline has not passed.


| Query | Meaning |
| --- | --- |
| `search` | Text in the title, company, or description |
| `location` | Part of the location |
| `category` | Category id |
| `salary` | Jobs that may pay at least this much a year |
| `workplace` | `on_site`, `hybrid`, `remote` |
| `employmentType` | `full_time`, `part_time`, `contract`, `internship` |
| `sort` | `newest` (default), `deadline`, `salary` |
| `page`, `pageSize` | From 1; `pageSize` is 10 by default, at most 50 |

Example: `GET /api/jobs?search=developer&sort=salary&page=1&pageSize=5`


Response `200`:

```json
{
  "jobs": [
    {
      "id": 2,
      "recruiterId": 2,
      "categoryId": 1,
      "category": "Software Development",
      "title": "Backend Developer",
      "company": "Northwind Labs",
      "location": "Warsaw, Poland",
      "workplace": "on_site",
      "employmentType": "full_time",
      "description": "We are looking for a Backend Developer to join our team in Warsaw, Poland.",
      "salaryMin": 20000,
      "salaryMax": 30000,
      "deadline": "2027-01-28",
      "status": "published",
      "skills": [
        {
          "id": 3,
          "name": "Node.js"
        }
      ],
      "createdAt": "2026-12-14T17:08:17.764Z",
      "updatedAt": "2026-12-14T17:08:17.764Z"
    }
  ],
  "total": 2,
  "page": 1,
  "pageSize": 5
}
```

### GET /api/recruiter/jobs

Access: recruiter (own jobs), administrator (all jobs). Same filters, plus `status`.

Response `200`:

```json
{
  "jobs": [
    {
      "id": 10,
      "recruiterId": 2,
      "categoryId": 4,
      "category": "Operations",
      "title": "Security Engineer",
      "company": "Northwind Labs",
      "location": "Kraków, Poland",
      "workplace": "hybrid",
      "employmentType": "full_time",
      "description": "We are looking for a Security Engineer to join our team in Kraków, Poland.",
      "salaryMin": 30000,
      "salaryMax": 40000,
      "deadline": "2027-02-12",
      "status": "draft",
      "skills": [
        {
          "id": 5,
          "name": "Docker"
        }
      ],
      "createdAt": "2026-12-14T17:08:17.773Z",
      "updatedAt": "2026-12-14T17:08:17.773Z"
    }
  ]
}
```

### GET /api/jobs/:id

Access: anyone; drafts, closed, and expired jobs only for their recruiter and administrators.

Response `200`:

```json
{
  "job": {
    "id": 1,
    "recruiterId": 2,
    "categoryId": 1,
    "category": "Software Development",
    "title": "Frontend Developer",
    "company": "Northwind Labs",
    "location": "Warsaw, Poland",
    "workplace": "hybrid",
    "employmentType": "full_time",
    "description": "We are looking for a Frontend Developer to join our team in Warsaw, Poland.",
    "salaryMin": 18000,
    "salaryMax": 26000,
    "deadline": "2027-02-12",
    "status": "published",
    "skills": [
      {
        "id": 2,
        "name": "Angular"
      }
    ],
    "createdAt": "2026-12-14T17:08:17.762Z",
    "updatedAt": "2026-12-14T17:08:17.762Z"
  }
}
```

### POST /api/jobs

Access: recruiter, administrator. Required: title, company, location (up to 150 characters), description (up to 10,000), workplace, employmentType, categoryId, deadline (`YYYY-MM-DD`, not past). `status` is `draft` or `published`.

Request:

```json
{
  "title": "Product Designer",
  "company": "Northwind Labs",
  "location": "Warsaw, Poland",
  "workplace": "hybrid",
  "employmentType": "full_time",
  "description": "Design our next product.",
  "categoryId": 3,
  "deadline": "2099-01-31",
  "salaryMin": 12000,
  "salaryMax": 18000,
  "skillIds": [
    8
  ],
  "status": "draft"
}
```

Response `201`:

```json
{
  "job": {
    "id": 11,
    "recruiterId": 2,
    "categoryId": 3,
    "category": "Design",
    "title": "Product Designer",
    "company": "Northwind Labs",
    "location": "Warsaw, Poland",
    "workplace": "hybrid",
    "employmentType": "full_time",
    "description": "Design our next product.",
    "salaryMin": 12000,
    "salaryMax": 18000,
    "deadline": "2099-01-31",
    "status": "draft",
    "skills": [
      {
        "id": 8,
        "name": "Figma"
      }
    ],
    "createdAt": "2026-12-14T17:08:18.743Z",
    "updatedAt": "2026-12-14T17:08:18.743Z"
  }
}
```

### PATCH /api/jobs/:id

Access: the job's recruiter, administrator. Any field above. Status only moves `draft` → `published` → `closed`.

Request:

```json
{
  "status": "published"
}
```

Response `200`:

```json
{
  "job": {
    "id": 11,
    "recruiterId": 2,
    "categoryId": 3,
    "category": "Design",
    "title": "Product Designer",
    "company": "Northwind Labs",
    "location": "Warsaw, Poland",
    "workplace": "hybrid",
    "employmentType": "full_time",
    "description": "Design our next product.",
    "salaryMin": 12000,
    "salaryMax": 18000,
    "deadline": "2099-01-31",
    "status": "published",
    "skills": [
      {
        "id": 8,
        "name": "Figma"
      }
    ],
    "createdAt": "2026-12-14T17:08:18.743Z",
    "updatedAt": "2026-12-14T17:08:18.746Z"
  }
}
```

## Applications

### POST /api/jobs/:id/applications

Access: candidate. Once per job, up to the deadline. `coverLetter` up to 5,000 characters.

Request:

```json
{
  "coverLetter": "I enjoy research-driven design."
}
```

Response `201`:

```json
{
  "application": {
    "id": 17,
    "jobId": 11,
    "candidateId": 9,
    "coverLetter": "I enjoy research-driven design.",
    "stage": "new",
    "withdrawnAt": null,
    "createdAt": "2026-12-14T17:08:18.749Z",
    "updatedAt": "2026-12-14T17:08:18.749Z"
  }
}
```

### GET /api/applications

Access: candidate (own). Never includes notes or history.

Response `200`:

```json
{
  "applications": [
    {
      "id": 17,
      "jobId": 11,
      "candidateId": 9,
      "coverLetter": "I enjoy research-driven design.",
      "stage": "new",
      "withdrawnAt": null,
      "createdAt": "2026-12-14T17:08:18.749Z",
      "updatedAt": "2026-12-14T17:08:18.749Z",
      "job": {
        "title": "Product Designer",
        "company": "Northwind Labs",
        "status": "published",
        "deadline": "2099-01-31"
      }
    }
  ]
}
```

### GET /api/jobs/:id/applications

Access: the job's recruiter, administrator.

Response `200`:

```json
{
  "applications": [
    {
      "id": 17,
      "jobId": 11,
      "candidateId": 9,
      "coverLetter": "I enjoy research-driven design.",
      "stage": "new",
      "withdrawnAt": null,
      "createdAt": "2026-12-14T17:08:18.749Z",
      "updatedAt": "2026-12-14T17:08:18.749Z",
      "candidate": {
        "name": "Malika Yusupova",
        "email": "malika@example.com"
      },
      "skillMatch": {
        "matched": 0,
        "required": 1,
        "percent": 0
      }
    }
  ]
}
```

### PATCH /api/applications/:id

Access: the job's recruiter, administrator. `new` → `screening` → `interview` → `offer` → `hired`, or `rejected` from any stage before `hired`.

Request:

```json
{
  "stage": "screening"
}
```

Response `200`:

```json
{
  "application": {
    "id": 17,
    "jobId": 11,
    "candidateId": 9,
    "coverLetter": "I enjoy research-driven design.",
    "stage": "screening",
    "withdrawnAt": null,
    "createdAt": "2026-12-14T17:08:18.749Z",
    "updatedAt": "2026-12-14T17:08:18.755Z"
  }
}
```

### POST /api/applications/:id/notes

Access: the job's recruiter, administrator. `text` up to 2,000 characters.

Request:

```json
{
  "text": "Ask for a portfolio."
}
```

Response `201`:

```json
{
  "application": {
    "id": 17,
    "jobId": 11,
    "candidateId": 9,
    "coverLetter": "I enjoy research-driven design.",
    "stage": "screening",
    "withdrawnAt": null,
    "createdAt": "2026-12-14T17:08:18.749Z",
    "updatedAt": "2026-12-14T17:08:18.755Z"
  },
  "notes": [
    {
      "id": 10,
      "text": "Ask for a portfolio.",
      "author": "Rachel Kim",
      "createdAt": "2026-12-14T17:08:18.758Z"
    }
  ],
  "history": [
    {
      "id": 49,
      "action": "applied",
      "actor": "Malika Yusupova",
      "fromStage": null,
      "toStage": "new",
      "createdAt": "2026-12-14T17:08:18.749Z"
    }
  ]
}
```

### GET /api/applications/:id

Access: the job's recruiter, administrator. Notes and audit log.

Response `200`:

```json
{
  "application": {
    "id": 17,
    "jobId": 11,
    "candidateId": 9,
    "coverLetter": "I enjoy research-driven design.",
    "stage": "screening",
    "withdrawnAt": null,
    "createdAt": "2026-12-14T17:08:18.749Z",
    "updatedAt": "2026-12-14T17:08:18.755Z"
  },
  "notes": [
    {
      "id": 10,
      "text": "Ask for a portfolio.",
      "author": "Rachel Kim",
      "createdAt": "2026-12-14T17:08:18.758Z"
    }
  ],
  "history": [
    {
      "id": 49,
      "action": "applied",
      "actor": "Malika Yusupova",
      "fromStage": null,
      "toStage": "new",
      "createdAt": "2026-12-14T17:08:18.749Z"
    }
  ]
}
```

## Removing

### POST /api/applications/:id/withdraw

Access: candidate (own). Not once `hired` or `rejected`. The candidate cannot apply again.

Response `200`:

```json
{
  "application": {
    "id": 17,
    "jobId": 11,
    "candidateId": 9,
    "coverLetter": "I enjoy research-driven design.",
    "stage": "screening",
    "withdrawnAt": "2026-12-14T17:08:18.866Z",
    "createdAt": "2026-12-14T17:08:18.749Z",
    "updatedAt": "2026-12-14T17:08:18.866Z"
  }
}
```

### DELETE /api/jobs/:id

Access: the job's recruiter, administrator. Refused with `409` when the job has applications; close it instead.

Response `204`, no body.
