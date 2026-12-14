import { Routes } from '@angular/router';
import { requireRole, requireSignIn, visitorsOnly } from './core/guards';

export const routes: Routes = [
  { path: '', title: 'Find a job', pathMatch: 'full', loadComponent: () => import('./pages/jobs').then((m) => m.Jobs) },
  { path: 'jobs/:id', title: 'Job', loadComponent: () => import('./pages/job-detail').then((m) => m.JobDetail) },
  { path: 'login', title: 'Sign in', canActivate: [visitorsOnly], loadComponent: () => import('./pages/sign-in').then((m) => m.SignIn) },
  { path: 'register', title: 'Register', canActivate: [visitorsOnly], loadComponent: () => import('./pages/register').then((m) => m.Register) },
  {
    path: 'applications',
    title: 'My applications',
    canActivate: [requireRole('candidate')],
    loadComponent: () => import('./pages/my-applications').then((m) => m.MyApplications),
  },
  {
    path: 'recruiter/jobs',
    title: 'My postings',
    canActivate: [requireRole('recruiter', 'admin')],
    loadComponent: () => import('./pages/recruiter-jobs').then((m) => m.RecruiterJobs),
  },
  {
    path: 'recruiter/jobs/new',
    title: 'New posting',
    canActivate: [requireRole('recruiter', 'admin')],
    loadComponent: () => import('./pages/job-form').then((m) => m.JobForm),
  },
  {
    path: 'recruiter/jobs/:id/edit',
    title: 'Edit posting',
    canActivate: [requireRole('recruiter', 'admin')],
    loadComponent: () => import('./pages/job-form').then((m) => m.JobForm),
  },
  {
    path: 'recruiter/jobs/:id/applications',
    title: 'Applications',
    canActivate: [requireRole('recruiter', 'admin')],
    loadComponent: () => import('./pages/job-applications').then((m) => m.JobApplications),
  },
  {
    path: 'profile',
    title: 'My profile',
    canActivate: [requireSignIn],
    loadComponent: () => import('./pages/profile').then((m) => m.Profile),
  },
  {
    path: 'admin/users',
    title: 'Users',
    canActivate: [requireRole('admin')],
    loadComponent: () => import('./pages/admin-users').then((m) => m.AdminUsers),
  },
  {
    path: 'admin/categories',
    title: 'Categories',
    canActivate: [requireRole('admin')],
    loadComponent: () => import('./pages/admin-catalog').then((m) => m.AdminCatalog),
    data: { kind: 'categories' },
  },
  {
    path: 'admin/skills',
    title: 'Skills',
    canActivate: [requireRole('admin')],
    loadComponent: () => import('./pages/admin-catalog').then((m) => m.AdminCatalog),
    data: { kind: 'skills' },
  },
  {
    path: 'forbidden',
    title: 'No access',
    loadComponent: () => import('./pages/message').then((m) => m.Message),
    data: { heading: 'No access', text: 'Your account type cannot open this page.' },
  },
  { path: '**', title: 'Not found', loadComponent: () => import('./pages/message').then((m) => m.Message) },
];
