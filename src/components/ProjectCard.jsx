import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { lightsUp } from '../lib/motion';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import { resolveAsset, isRealLink } from '../lib/assets';
import { getCount, incrementCount } from '../utils/counterApi';
import SlidingNumber from './anim/SlidingNumber';
import './ProjectCard.css';

export default function ProjectCard({ project, index, onEdit }) {
  const { isAdmin, deleteProject, setViewingProject } = useMuseum();
  const { t: tr } = useTranslation();
  const ref    = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });
  // Appreciation counts are fetched only as a card approaches the viewport —
  // one request per card the visitor actually reaches, not ten on page load.
  const nearView = useInView(ref, { once: true, margin: '200px' });

  // 3D Tilt Logic
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  // Softer spring for smoother, more premium tilt
  const springX = useSpring(x, { stiffness: 150, damping: 20 });
  const springY = useSpring(y, { stiffness: 150, damping: 20 });
  
  // Only apply tilt on desktop to avoid mobile glitches
  const rotateX = useTransform(springY, [-0.5, 0.5], ["6deg", "-6deg"]);
  const rotateY = useTransform(springX, [-0.5, 0.5], ["-6deg", "6deg"]);

  const handleMouseMove = (e) => {
    if (!ref.current || window.matchMedia('(pointer: coarse)').matches) return;
    const rect = ref.current.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    x.set(mouseX / width - 0.5);
    y.set(mouseY / height - 0.5);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  const collabNames = (project.collaborators || []).map(c => c.name).filter(Boolean);

  // Appreciate Button Logic
  const [likes, setLikes] = useState(project.likes || 0);
  const [hasLiked, setHasLiked] = useState(() => {
    try { return localStorage.getItem(`hasLiked_${project.id}`) === 'true'; } catch { return false; }
  });

  useEffect(() => {
    if (!nearView) return;
    let cancelled = false;
    getCount(project.id).then(count => {
      if (!cancelled && count !== null) setLikes(count);
    });
    return () => { cancelled = true; };
  }, [project.id, nearView]);

  const handleLike = (e) => {
    e.stopPropagation();
    
    const isLiking = !hasLiked;
    const action = isLiking ? 'up' : 'down';
    
    // Optimistic local update
    setLikes(prev => isLiking ? prev + 1 : Math.max(0, prev - 1));
    setHasLiked(isLiking);
    try { 
      if (isLiking) {
        localStorage.setItem(`hasLiked_${project.id}`, 'true'); 
      } else {
        localStorage.removeItem(`hasLiked_${project.id}`);
      }
    } catch {}
    
    // Global API update (No abort timeout for writes so they are guaranteed to reach the server)
    incrementCount(project.id, action).then(count => {
      if (count !== null) setLikes(count);
    });
  };

  return (
    <motion.article
      ref={ref}
      className="pcard"
      onClick={() => setViewingProject(project)}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      {...lightsUp(inView, index * 0.07)}
      style={{ 
        rotateX, 
        rotateY, 
        transformPerspective: 1200, 
        transformStyle: "preserve-3d" 
      }}
      data-cursor-label={tr('cursor.view')}
    >
      {/* ── Swatch / Cover ── shares a layoutId with the modal hero so the
           image morphs seamlessly between the two on open/close. ── */}
      <motion.div
        layoutId={`cover-${project.id}`}
        className={`pcard-swatch ${project.coverImage ? 'has-cover' : ''}`}
        style={project.coverImage
          ? { backgroundImage: `url(${resolveAsset(project.coverImage)})` }
          : { background: project.color }
        }
        onClick={() => { x.set(0); y.set(0); setViewingProject(project); }}
        role={project.coverImage ? 'img' : undefined}
        aria-label={project.coverImage ? `Cover image for ${project.title}` : undefined}
      >
        {!project.coverImage && (
          <div className="pcard-accent-dot" style={{ background: project.accentColor }}></div>
        )}
        {project.coverImage && <div className="pcard-cover-overlay"></div>}
        <span className="pcard-view-label mono" aria-hidden="true">View Exhibit</span>

        <div className="pcard-swatch-meta">
          <div className="pcard-year"><span className="pcard-year-text">{project.year}</span></div>
          {project.status && <div className="pcard-status"><span className="pcard-status-text">{project.status}</span></div>}
        </div>

        {/* Screenshot count badge */}
        {project.screenshots?.length > 0 && (
          <div className="pcard-photos-badge mono">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/>
              <polyline points="21 15 16 10 5 21"/>
            </svg>
            {project.screenshots.length}
          </div>
        )}
      </motion.div>

      {/* ── Body ── */}
      <div className="pcard-body" style={{ transform: "translateZ(30px)" }}>
        <div className="pcard-meta">
          <span className="pcard-cat mono">{project.category}</span>
          <span className="pcard-index mono">— {String(index + 1).padStart(2, '0')}</span>
        </div>

        <div className="pcard-title-wrap">
          <h3 className="pcard-title serif">
            <button
              type="button"
              className="pcard-title-btn"
              onClick={() => { x.set(0); y.set(0); setViewingProject(project); }}
            >
              {project.title}
            </button>
          </h3>
          {project.subtitle && <p className="pcard-subtitle">{project.subtitle}</p>}
        </div>

        <p className="pcard-desc">{project.description}</p>

        <div className="pcard-tech">
          {project.tech.map((t, i) => (
            <span key={i} className="pcard-tech-tag mono">{t}</span>
          ))}
        </div>

        {/* Credits plaque — instructor & collaborators, only when present */}
        {(project.instructor?.name || collabNames.length > 0) && (
          <div className="pcard-credits">
            {project.instructor?.name && (
              <div className="pcard-credit">
                <span className="pcard-credit-label mono">Instructor</span>
                <span className="pcard-credit-names">{project.instructor.name}</span>
              </div>
            )}
            {collabNames.length > 0 && (
              <div className="pcard-credit">
                <span className="pcard-credit-label mono">With</span>
                <span className="pcard-credit-names">{collabNames.join(', ')}</span>
              </div>
            )}
          </div>
        )}

        <div className="pcard-footer">
          <button className="pcard-view-btn" onClick={() => setViewingProject(project)}>
            <span>Read More</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M5 12h14M12 5l7 7-7 7"/>
            </svg>
          </button>

          <div className="pcard-links">
            <button 
              className={`pcard-icon-link heart-btn ${hasLiked ? 'liked' : ''}`} 
              onClick={handleLike} 
              aria-label="Appreciate" 
              title="Appreciate"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill={hasLiked ? "var(--gold)" : "none"} stroke={hasLiked ? "var(--gold)" : "currentColor"} strokeWidth="1.5">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
              </svg>
              <span className="likes-count mono"><SlidingNumber value={likes} /></span>
            </button>
            
            {isRealLink(project.repo) && (
              <a href={project.repo} className="pcard-icon-link" aria-label="Repository" title="Repo" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/>
                </svg>
              </a>
            )}
            {isRealLink(project.link) && (
              <a href={project.link} className="pcard-icon-link" aria-label="Live" title="Live" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                  <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
                </svg>
              </a>
            )}
          </div>

          {isAdmin && (
            <div className="pcard-admin-btns">
              <button className="pcard-admin-btn edit" onClick={(e) => { e.stopPropagation(); onEdit(project); }} title="Edit">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
              </button>
              <button className="pcard-admin-btn delete" onClick={(e) => { e.stopPropagation(); if (confirm(`Delete "${project.title}"?`)) deleteProject(project.id); }} title="Delete">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                </svg>
              </button>
            </div>
          )}
        </div>
      </div>
    </motion.article>
  );
}
