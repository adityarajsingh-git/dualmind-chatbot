import { useState } from 'react';
import type { JobRole } from '../types';
import { jobRoles } from '../data/mockData';
import { jobDepartments, filterJobs } from '../utils/resumeParser';
import type { Application } from '../utils/applications';
import { loadLastResume } from '../utils/resumeParser';
import { loadShortlist, saveShortlist, toggleId, toggleCompare, compareRoles, MAX_COMPARE } from '../utils/shortlist';

interface Props {
  dark: boolean;
  applications: Application[];
  onClose: () => void;
  onApply: (job: JobRole) => void;
  onCheckFit: () => void;
}

export default function OpenRolesModal({ dark, applications, onClose, onApply, onCheckFit }: Props) {
  const [roleDept, setRoleDept] = useState('All');
  const [onlySaved, setOnlySaved] = useState(false);
  const [saved, setSaved] = useState(() => loadShortlist(jobRoles));
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [resume] = useState(() => loadLastResume());
  const toggleSaved = (id: string) => setSaved((cur) => { const next = toggleId(cur, id); saveShortlist(next); return next; });
  const chip = (on: boolean) => ({padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', border: '1px solid #c7d2fe', backgroundColor: on ? '#4f46e5' : 'white', color: on ? 'white' : '#4f46e5'});
  const visible = filterJobs(jobRoles, roleDept).filter((j) => !onlySaved || saved.includes(j.id));
  const columns = compareRoles(jobRoles.filter((j) => picked.includes(j.id)), resume);
  return (
      <div data-dm-modal role="dialog" aria-modal="true" aria-label="Open roles" className={dark ? 'dm-dark-modal' : undefined} style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
      }}>
        <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
            <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>{comparing ? 'Compare roles' : 'Open roles'}</h2>
            <button aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
          </div>
          {comparing ? (
            <div>
              <button onClick={() => setComparing(false)} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontSize: '13px', fontWeight: 600, padding: 0, marginBottom: '12px'}}>← Back to roles</button>
              {!resume && <p role="status" style={{fontSize: '12px', color: '#64748b', margin: '0 0 10px'}}>Upload a resume to see how well you fit each role.</p>}
              <div style={{display: 'grid', gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`, gap: '8px'}}>
                {columns.map(({ job, shared, unique, fit }) => (
                  <div key={job.id} role="group" aria-label={`${job.title} comparison`} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '10px', fontSize: '12px', color: '#334155', minWidth: 0, overflowWrap: 'anywhere'}}>
                    <div style={{fontWeight: 700, fontSize: '14px', overflowWrap: 'anywhere'}}>{job.title}</div>
                    <div style={{color: '#64748b', marginBottom: '6px'}}>{job.department}</div>
                    <div>🕑 {job.experience}</div>
                    <div style={{marginBottom: '6px'}}>📍 {job.location}</div>
                    {fit && <div style={{fontWeight: 700, color: fit.score >= 70 ? '#059669' : '#b45309', marginBottom: '6px'}}>Your fit: {fit.score}%{fit.experienceOk ? '' : ' (experience gap)'}</div>}
                    <div style={{fontWeight: 600}}>In every role</div>
                    <div style={{marginBottom: '6px', color: '#64748b'}}>{shared.length ? shared.join(', ') : 'None'}</div>
                    <div style={{fontWeight: 600}}>Only this role</div>
                    <div style={{marginBottom: '8px', color: '#64748b'}}>{unique.length ? unique.join(', ') : 'None'}</div>
                    <button onClick={() => onApply(job)} style={{width: '100%', padding: '6px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Apply</button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px'}}>
            {['All', ...jobDepartments(jobRoles)].map((d) => (
              <button key={d} aria-pressed={roleDept === d} onClick={() => setRoleDept(d)} style={chip(roleDept === d)}>
                {d}
              </button>
            ))}
            <button aria-pressed={onlySaved} onClick={() => setOnlySaved((v) => !v)} style={chip(onlySaved)}>
              ★ Saved ({saved.length})
            </button>
          </div>
          {visible.length === 0 ? (
            <p role="status" style={{color: '#64748b', fontSize: '14px'}}>
              {onlySaved ? 'No saved roles here yet. Tap ☆ on a role to save it for later.' : 'No open roles in this department right now.'}
            </p>
          ) : visible.map((job) => (
            <div key={job.id} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '12px 14px', marginBottom: '10px'}}>
              <div style={{display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px'}}>
                <div style={{fontWeight: 700, fontSize: '15px'}}>{job.title} <span style={{fontWeight: 500, fontSize: '12px', color: '#64748b'}}>· {job.department}</span></div>
                <button
                  aria-pressed={saved.includes(job.id)}
                  aria-label={`Save ${job.title}`}
                  onClick={() => toggleSaved(job.id)}
                  style={{background: 'none', border: 'none', cursor: 'pointer', fontSize: '20px', lineHeight: 1, color: saved.includes(job.id) ? '#f59e0b' : '#94a3b8'}}
                >
                  {saved.includes(job.id) ? '★' : '☆'}
                </button>
              </div>
              <div style={{fontSize: '13px', color: '#475569', margin: '4px 0'}}>{job.description}</div>
              <div style={{fontSize: '12px', color: '#64748b', marginBottom: '6px'}}>🕑 {job.experience} · 📍 {job.location}</div>
              <div style={{display: 'flex', flexWrap: 'wrap', gap: '4px'}}>
                {job.requirements.map((r) => (
                  <span key={r} style={{fontSize: '11px', padding: '2px 8px', borderRadius: '999px', backgroundColor: '#eef2ff', color: '#4338ca'}}>{r}</span>
                ))}
              </div>
              <div style={{display: 'flex', alignItems: 'center', gap: '14px', marginTop: '10px'}}>
                <button
                  onClick={() => onApply(job)}
                  style={{padding: '6px 14px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600}}
                >
                  {applications.some(a => a.jobId === job.id) ? 'Apply again' : 'Apply'}
                </button>
                <label style={{fontSize: '12px', color: '#475569', display: 'flex', alignItems: 'center', gap: '4px'}}>
                  <input
                    type="checkbox"
                    aria-label={`Compare ${job.title}`}
                    checked={picked.includes(job.id)}
                    disabled={!picked.includes(job.id) && picked.length >= MAX_COMPARE}
                    onChange={() => setPicked((cur) => toggleCompare(cur, job.id))}
                  />
                  Compare
                </label>
              </div>
            </div>
          ))}
          {picked.length > 0 && (
            <div style={{display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px', fontSize: '13px', color: '#475569'}}>
              <button
                disabled={picked.length < 2}
                onClick={() => setComparing(true)}
                style={{padding: '6px 14px', borderRadius: '8px', border: '1px solid #4f46e5', backgroundColor: 'white', color: '#4f46e5', fontWeight: 600, fontSize: '13px', cursor: picked.length < 2 ? 'not-allowed' : 'pointer', opacity: picked.length < 2 ? 0.5 : 1}}
              >
                Compare ({picked.length})
              </button>
              <span>{picked.length < 2 ? 'Pick at least 2 roles' : `Up to ${MAX_COMPARE} roles`}</span>
              <button onClick={() => setPicked([])} style={{background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '12px', textDecoration: 'underline'}}>Clear</button>
            </div>
          )}
            </>
          )}
          <button
            onClick={onCheckFit}
            style={{width: '100%', padding: '12px', background: 'linear-gradient(135deg, #10b981, #059669)', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}
          >
            Check my fit — upload resume
          </button>
        </div>
      </div>
  );
}
