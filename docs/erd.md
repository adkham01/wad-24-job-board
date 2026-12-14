# Database diagram

The schema is defined by the migrations in
[`backend/src/db/migrations.ts`](../backend/src/db/migrations.ts). In the
assignment's terms, `jobs` are offers, `stage` is the recruitment stage, and
`cover_letter` is the cover note. GitHub renders the diagram below.

```mermaid
erDiagram
    users ||--o{ jobs : "recruiter owns"
    users ||--o{ applications : "candidate sends"
    users ||--o{ user_skills : has
    users ||--o{ sessions : "signed in as"
    users ||--o{ notes : writes
    users ||--o{ audit_events : causes
    categories ||--o{ jobs : groups
    skills ||--o{ user_skills : ""
    skills ||--o{ job_skills : ""
    jobs ||--o{ job_skills : requires
    jobs ||--o{ applications : receives
    applications ||--o{ notes : has
    applications ||--o{ audit_events : records

    users {
        integer id PK
        text email UK
        text password_hash
        text name
        text role "candidate, recruiter, admin"
        integer active
        text created_at
    }
    sessions {
        text token_hash PK
        integer user_id FK
        text expires_at
    }
    categories {
        integer id PK
        text name UK
    }
    skills {
        integer id PK
        text name UK
    }
    user_skills {
        integer user_id PK, FK
        integer skill_id PK, FK
    }
    jobs {
        integer id PK
        integer recruiter_id FK
        integer category_id FK
        text title
        text company
        text location
        text workplace
        text employment_type
        text description
        integer salary_min
        integer salary_max
        text deadline
        text status "draft, published, closed"
        text created_at
        text updated_at
    }
    job_skills {
        integer job_id PK, FK
        integer skill_id PK, FK
    }
    applications {
        integer id PK
        integer job_id FK "unique with candidate_id"
        integer candidate_id FK
        text cover_letter
        text stage "new, screening, interview, offer, hired, rejected"
        text withdrawn_at
        text created_at
        text updated_at
    }
    notes {
        integer id PK
        integer application_id FK
        integer author_id FK
        text text
        text created_at
    }
    audit_events {
        integer id PK
        integer application_id FK
        integer actor_id FK
        text action
        text from_stage
        text to_stage
        text created_at
    }
```
