import { useState } from 'react';
import type { JobRole } from '../types';
import { jobRoles } from '../data/mockData';
import { jobDepartments, filterJobs } from '../utils/resumeParser';
import type { Application } from '../utils/applications';

interface Props {
  dark: boolean;
  applications: Application[];
  onClose: () => void;
  onApply: (job: JobRole) => void;
  onCheckFit: () => void;
}

export default function OpenRolesModal({ dark, applications, onClose, onApply, onCheckFit }: Props) {
  const [roleDept, setRoleDept] = useState('All');
  return (
      <div data-dm-modal role="dialog" aria-modal="true" aria-label="Open roles" className={dark ? 'dm-dark-modal' : undefined} style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
      }}>
        <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
            <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Open roles</h2>
            <button aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
          </div>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px'}}>
            {['All', ...jobDepartments(jobRoles)].map((d) => (
              <button
                key={d}
                aria-pressed={roleDept === d}
                onClick={() => setRoleDept(d)}
                style={{padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', border: '1px solid #c7d2fe', backgroundColor: roleDept === d ? '#4f46e5' : 'white', color: roleDept === d ? 'white' : '#4f46e5'}}
              >
                {d}
              </button>
            ))}
          </div>
          {filterJobs(jobRoles, roleDept).length === 0 ? (
            <p role="status" style={{color: '#64748b', fontSize: '14px'}}>No open roles in this department right now.</p>
          ) : filterJobs(jobRoles, roleDept).map((job) => (
            <div key={job.id} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '12px 14px', marginBottom: '10px'}}>
              <div style={{fontWeight: 700, fontSize: '15px'}}>{job.title} <span style={{fontWeight: 500, fontSize: '12px', color: '#64748b'}}>· {job.department}</span></div>
              <div style={{fontSize: '13px', color: '#475569', margin: '4px 0'}}>{job.description}</div>
              <div style={{fontSize: '12px', color: '#64748b', marginBottom: '6px'}}>🕑 {job.experience} · 📍 {job.location}</div>
              <div style={{display: 'flex', flexWrap: 'wrap', gap: '4px'}}>
                {job.requirements.map((r) => (
                  <span key={r} style={{fontSize: '11px', padding: '2px 8px', borderRadius: '999px', backgroundColor: '#eef2ff', color: '#4338ca'}}>{r}</span>
                ))}
              </div>
              <button
                onClick={() => onApply(job)}
                style={{marginTop: '10px', padding: '6px 14px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600}}
              >
                {applications.some(a => a.jobId === job.id) ? 'Apply again' : 'Apply'}
              </button>
            </div>
          ))}
          <button
            onClick={() => onCheckFit}
            style={{width: '100%', padding: '12px', background: 'linear-gradient(135deg, #10b981, #059669)', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}
          >
            Check my fit — upload resume
          </button>
        </div>
      </div>
  );
}
