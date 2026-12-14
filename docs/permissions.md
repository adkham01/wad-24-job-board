# Permission matrix

Enforced by the API; the user interface shows only what a role can use. "Own"
means the recruiter's own jobs and the applications to them, or the candidate's
own applications.

| Function | Guest | Candidate | Recruiter | Administrator |
| --- | :---: | :---: | :---: | :---: |
| Register and sign in | ✔ | – | – | – |
| Edit own name, password, and skills | – | ✔ | ✔ | ✔ |
| Browse and search open jobs | ✔ | ✔ | ✔ | ✔ |
| Apply for a job, withdraw an application | – | ✔ | – | – |
| View own applications and their stage | – | ✔ (own) | – | – |
| Create, edit, publish, close, delete jobs | – | – | ✔ (own) | ✔ |
| View applicants and their skill match | – | – | ✔ (own) | ✔ |
| Move applications between stages | – | – | ✔ (own) | ✔ |
| Read and add internal notes, read the audit log | – | – | ✔ (own) | ✔ |
| Create, rename, delete categories and skills | – | – | – | ✔ |
| Manage accounts and roles | – | – | – | ✔ |

Anyone may read the list of categories and skills, which forms and search need.
Administrators cannot change their own role or status, or delete themselves.
