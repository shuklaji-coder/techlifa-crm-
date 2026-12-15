import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiFetch } from '../../lib/api';
import type { AuthUser, LeadDetailResponse } from '../../types/crm';

const schema = z.object({
  businessName: z.string().trim().min(2, 'Business Name is required'),
  contactPerson: z.string().trim().optional(),
  phone: z.string().trim().min(7, 'Valid phone number is required'),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  websiteUrl: z.string().trim().optional(),
  businessCategory: z.string().trim().optional(),
  businessLocation: z.string().trim().optional(),
  leadSource: z.string().min(1, 'Lead Source is required'),
  serviceRequired: z.string().min(1, 'Service Required is required'),
  estimatedBudget: z.coerce.number().min(0, 'Budget must be 0 or greater').default(0),
  assignedTo: z.string().optional(),
  initialNotes: z.string().trim().optional(),
  nextFollowUpAt: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface DuplicateMatch {
  id: string;
  lead_code: string;
  business_name: string;
  phone: string;
  email: string | null;
  assigned_to_name: string;
  stage_name: string;
}

export function NewLeadModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user, meta } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [overrideReason, setOverrideReason] = useState('');
  const [requireOverride, setRequireOverride] = useState(false);

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<{ users: AuthUser[] }>('/api/users'),
    enabled: open,
  });

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      leadSource: meta?.sources[0] ?? 'Google Maps',
      serviceRequired: meta?.services[0] ?? 'Business Website',
      estimatedBudget: 0,
      assignedTo: user?.id,
    },
  });

  const watchedPhone = watch('phone');
  const watchedEmail = watch('email');

  useEffect(() => {
    if (!open) return;
    const digits = (watchedPhone ?? '').replace(/\D/g, '');
    const email = (watchedEmail ?? '').trim();
    if (digits.length < 7 && !email.includes('@')) {
      setDuplicates([]);
      setRequireOverride(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (watchedPhone) params.set('phone', watchedPhone);
        if (email) params.set('email', email);
        const res = await apiFetch<{ hasDuplicate: boolean; matches: DuplicateMatch[] }>(
          `/api/leads/check-duplicate?${params.toString()}`
        );
        setDuplicates(res.matches);
        if (res.matches.length === 0) setRequireOverride(false);
      } catch {
        // ignore transient check errors
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [watchedPhone, watchedEmail, open]);

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<LeadDetailResponse>('/api/leads', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      showToast(
        `Lead ${data.lead.lead_code} created`,
        'success',
        `${data.lead.business_name} added by ${data.lead.created_by_name}.`
      );
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['follow-ups'] });
      reset();
      setDuplicates([]);
      setOverrideReason('');
      setRequireOverride(false);
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        const details = err.details as { duplicates?: DuplicateMatch[] } | undefined;
        if (details?.duplicates) setDuplicates(details.duplicates);
        if (user?.role === 'SUPER_ADMIN') {
          setRequireOverride(true);
          showToast('Duplicate detected', 'info', 'Provide an admin override reason to proceed.');
          return;
        }
        showToast('Duplicate Lead Blocked', 'error', err.message);
        return;
      }
      showToast('Failed to create lead', 'error', err instanceof Error ? err.message : undefined);
    },
  });

  if (!open) return null;

  const onSubmit = (values: FormValues) => {
    const payload: Record<string, unknown> = {
      ...values,
      email: values.email || null,
      nextFollowUpAt: values.nextFollowUpAt ? new Date(values.nextFollowUpAt).toISOString() : null,
    };

    if (user?.role !== 'SUPER_ADMIN') {
      delete payload.assignedTo;
    }

    if (duplicates.length > 0 && user?.role === 'SUPER_ADMIN') {
      if (!requireOverride) {
        setRequireOverride(true);
        return;
      }
      payload.overrideDuplicate = true;
      payload.duplicateOverrideReason = overrideReason;
    }

    mutation.mutate(payload);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17231D]/55 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E3E8E5] bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E3E8E5] bg-white px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#17231D]">Add New Lead</h2>
            <p className="text-xs text-[#718078]">
              Created By is automatically recorded as <span className="font-semibold text-[#0B3D2E]">{user?.name}</span>
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-[#718078] hover:bg-[#F7F8F7]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 p-6">
          {duplicates.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div className="flex-1 text-xs text-amber-900">
                  <p className="font-semibold">Potential Duplicate Lead Detected</p>
                  <ul className="mt-1.5 space-y-1">
                    {duplicates.map((d) => (
                      <li key={d.id}>
                        <span className="font-mono font-semibold">{d.lead_code}</span> — {d.business_name} ({d.phone}) • Assigned to{' '}
                        <span className="font-medium">{d.assigned_to_name}</span> ({d.stage_name})
                      </li>
                    ))}
                  </ul>
                  {user?.role !== 'SUPER_ADMIN' ? (
                    <p className="mt-2 font-medium text-red-700">
                      Duplicate leads are blocked for employees. Contact Rohan Shukla if an override is needed.
                    </p>
                  ) : (
                    <div className="mt-3">
                      <label className="block text-xs font-semibold text-amber-950">
                        Admin Override Reason (required to bypass duplicate warning)
                      </label>
                      <input
                        type="text"
                        value={overrideReason}
                        onChange={(e) => {
                          setOverrideReason(e.target.value);
                          setRequireOverride(true);
                        }}
                        placeholder="e.g., Separate regional branch with different decision maker"
                        className="input-field mt-1 border-amber-300"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">
                Business Name <span className="text-red-600">*</span>
              </label>
              <input {...register('businessName')} className="input-field" placeholder="e.g., Apex Dental Studio" />
              {errors.businessName && <p className="mt-1 text-xs text-red-600">{errors.businessName.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">Contact Person</label>
              <input {...register('contactPerson')} className="input-field" placeholder="e.g., Dr. Rahul Verma" />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">
                Phone Number <span className="text-red-600">*</span>
              </label>
              <input {...register('phone')} className="input-field" placeholder="+91 98260 00000" />
              {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">Email</label>
              <input {...register('email')} type="email" className="input-field" placeholder="owner@business.in" />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">Website URL</label>
              <input {...register('websiteUrl')} className="input-field" placeholder="https://example.com" />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">Business Category</label>
              <input {...register('businessCategory')} className="input-field" placeholder="Healthcare, Retail, Real Estate..." />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">Business Location</label>
              <input {...register('businessLocation')} className="input-field" placeholder="Indore, MP" />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">Estimated Budget (₹)</label>
              <input {...register('estimatedBudget')} type="number" min={0} className="input-field" placeholder="75000" />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">Lead Source</label>
              <select {...register('leadSource')} className="input-field">
                {(meta?.sources ?? []).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">Service Required</label>
              <select {...register('serviceRequired')} className="input-field">
                {(meta?.services ?? []).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {user?.role === 'SUPER_ADMIN' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#17231D]">Assigned Employee</label>
                <select {...register('assignedTo')} className="input-field">
                  {(usersData?.users ?? []).map((u) => (
                    <option key={u.id} value={u.id}>{u.name} — {u.designation}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17231D]">Next Follow-up Date & Time</label>
              <input {...register('nextFollowUpAt')} type="datetime-local" className="input-field" />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#17231D]">Initial Notes</label>
            <textarea
              {...register('initialNotes')}
              rows={3}
              className="input-field"
              placeholder="Key requirements, decision maker notes, or call context..."
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E3E8E5] pt-4">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending || (duplicates.length > 0 && user?.role !== 'SUPER_ADMIN')}
              className="btn-primary"
            >
              {mutation.isPending ? 'Creating Lead...' : duplicates.length > 0 && user?.role === 'SUPER_ADMIN' ? 'Override & Create Lead' : 'Create Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
