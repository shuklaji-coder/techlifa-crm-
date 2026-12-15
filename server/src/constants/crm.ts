export const LEAD_SOURCES = [
  'Google Maps',
  'LinkedIn',
  'Instagram',
  'Facebook',
  'Referral',
  'Website',
  'Cold Calling',
  'Walk-in',
  'Other',
] as const;

export const SERVICES_REQUIRED = [
  'Business Website',
  'E-commerce Website',
  'Web Application',
  'Mobile Application',
  'Website Redesign',
  'Maintenance',
  'Other',
] as const;

export const ACTIVITY_TYPES = [
  'Phone Call',
  'WhatsApp Message',
  'Email',
  'Meeting',
  'Proposal Sent',
  'Follow-up',
  'Note',
  'Status Change',
] as const;

export const FOLLOW_UP_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export const FOLLOW_UP_STATUSES = ['PENDING', 'COMPLETED', 'RESCHEDULED', 'CANCELLED'] as const;

export const TASK_CATEGORIES = [
  'CONTENT_CREATION',
  'CLIENT_COMMUNICATION',
  'FOLLOW_UP',
  'GENERAL',
] as const;

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;

export const PIPELINE_STAGES = [
  { slug: 'new', name: 'New', sortOrder: 1, isWon: false, isLost: false, colorHex: '#64748B' },
  { slug: 'contacted', name: 'Contacted', sortOrder: 2, isWon: false, isLost: false, colorHex: '#2563EB' },
  { slug: 'interested', name: 'Interested', sortOrder: 3, isWon: false, isLost: false, colorHex: '#0D9488' },
  { slug: 'meeting_scheduled', name: 'Meeting Scheduled', sortOrder: 4, isWon: false, isLost: false, colorHex: '#7C3AED' },
  { slug: 'proposal_sent', name: 'Proposal Sent', sortOrder: 5, isWon: false, isLost: false, colorHex: '#D97706' },
  { slug: 'negotiation', name: 'Negotiation', sortOrder: 6, isWon: false, isLost: false, colorHex: '#C9A86A' },
  { slug: 'won', name: 'Won', sortOrder: 7, isWon: true, isLost: false, colorHex: '#145C43' },
  { slug: 'lost', name: 'Lost', sortOrder: 8, isWon: false, isLost: true, colorHex: '#DC2626' },
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];
export type ServiceRequired = (typeof SERVICES_REQUIRED)[number];
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export type FollowUpPriority = (typeof FOLLOW_UP_PRIORITIES)[number];
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];
export type TaskCategory = (typeof TASK_CATEGORIES)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];
