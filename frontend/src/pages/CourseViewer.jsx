import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../api';
import NavHeader from './NavHeader';
import LoadingSpinner from '../components/LoadingSpinner';
import { getMediaUrl, FALLBACK_COURSE_THUMBNAIL } from '../utils/media';
import { toast } from '../components/Toast';
import Icon from '../components/Icon';
import LessonOutline from '../components/player/LessonOutline';
import '../components/player/player.css';

export default function CourseViewer({ user, onRefreshUser }) {
  const { id } = useParams();
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [activeLanguage, setActiveLanguage] = useState('');
  const [activeChapter, setActiveChapter] = useState(null);
  const [activeLesson, setActiveLesson] = useState(null);
  const [progressPercent, setProgressPercent] = useState(0);
  const [courseProgress, setCourseProgress] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [commentPage, setCommentPage] = useState(1);
  const [totalCommentPages, setTotalCommentPages] = useState(1);
  const [replyingTo, setReplyingTo] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [videoProgressTimer, setVideoProgressTimer] = useState(null);
  const [commentTab, setCommentTab] = useState('public'); // 'public' or 'my'
  const [activeViewerTab, setActiveViewerTab] = useState('chapters'); // 'chapters' | 'discussion' | 'followup' | 'resources'
  const [selectedResourceIndex, setSelectedResourceIndex] = useState(0);
  const [userComments, setUserComments] = useState([]);
  const iframeRef = useRef(null);
  const navigate = useNavigate();

  // Load course and progress
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        setLoadError(null);
        const courseData = await api.getCourseLearn(id);
        setCourse(courseData);
        
        let defaultLang = courseData.languages?.[0] || '';
        
        let progressData = null;
        try {
          progressData = await api.getCourseProgress(id);
          
          if (progressData) {
            progressData.completedLessons = Array.isArray(progressData.completedLessons) 
              ? progressData.completedLessons.map(i => (i?._id || i).toString())
              : [];
            progressData.completedChapters = Array.isArray(progressData.completedChapters)
              ? progressData.completedChapters
              : [];
          }
          
          setCourseProgress(progressData);
          setProgressPercent(progressData?.progress || 0);
          
          if (progressData?.activeLanguage) {
            defaultLang = progressData.activeLanguage;
          }
        } catch (err) {
          console.error('Error fetching progress:', err);
          setCourseProgress({
            completedLessons: [],
            completedChapters: [],
            progress: 0
          });
        }
        
        setActiveLanguage(defaultLang);
        
        const langContent = courseData.content?.find(c => c.language === defaultLang);
        
        if (langContent?.chapters?.length > 0) {
          let targetLesson = null;
          
          if (progressData?.lastWatchedLesson) {
            const lessonId = progressData.lastWatchedLesson.id;
            
            for (const chapter of langContent.chapters) {
              if (chapter._id === lessonId) {
                targetLesson = chapter;
                break;
              }
            }
          }
          
          if (!targetLesson) {
            targetLesson = langContent.chapters[0];
          }
          
          setActiveChapter(targetLesson);
          setActiveLesson(targetLesson);
        }
        
      } catch (err) {
        console.error('Error opening classroom:', err);
        if (err.status === 401) {
          localStorage.removeItem('token');
          const isExpired = err.data?.code === 'SESSION_EXPIRED' || /another device|expired/i.test(err.message || '');
          toast.info(isExpired ? 'Your session expired. Please sign in again to continue.' : 'Please sign in to access this course.');
          navigate(`/auth?next=${encodeURIComponent(`/course/${id}`)}&reason=${isExpired ? 'session_expired' : 'auth_required'}`, { replace: true });
        } else if (err.status === 403) {
          toast.error('Please enroll in this course to access the lessons.');
          navigate(`/sale/${id}`, { replace: true });
        } else if (err.status === 404) {
          toast.error('Course not found.');
          navigate('/all-courses', { replace: true });
        } else {
          setLoadError(err.message || 'Unable to load this course right now. Please try again.');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id, navigate]);

  const loadComments = useCallback(async (page = 1) => {
    if (!activeLesson) return;
    setCommentsLoading(true);
    try {
      const data = await api.getComments(id, activeLesson._id, page);
      
      // Process comments to ensure replies are properly structured
      const processedComments = (data.comments || []).map(comment => ({
        ...comment,
        replies: Array.isArray(comment.replies) ? comment.replies : [],
        replyCount: comment.replyCount || (Array.isArray(comment.replies) ? comment.replies.length : 0)
      }));
      
      if (page === 1) {
        setComments(processedComments);
      } else {
        setComments(prev => [...prev, ...processedComments]);
      }
      setTotalCommentPages(data.pagination?.pages || 1);
      setCommentPage(page);
    } catch (err) {
      console.error('Error loading comments:', err);
    } finally {
      setCommentsLoading(false);
    }
  }, [activeLesson, id]);

  const loadUserComments = useCallback(async () => {
    if (!activeLesson || !user) return;
    try {
      const data = await api.getComments(id, activeLesson._id, 1);
      const allComments = data.comments || [];
      
      const currentUserId = (user._id || user.id || '').toString();
      const userCommentsList = allComments.filter(comment =>
        (comment.userId?._id || comment.userId || '').toString() === currentUserId
      );
      
      const userCommentIds = userCommentsList.map(c => c._id);
      const repliesToUser = allComments.filter(comment => 
        comment.parentCommentId && userCommentIds.includes(comment.parentCommentId)
      );
      
      const allUserRelated = [...userCommentsList, ...repliesToUser];
      allUserRelated.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      
      const processedUserComments = allUserRelated.map(comment => ({
        ...comment,
        replies: Array.isArray(comment.replies) ? comment.replies : [],
        replyCount: comment.replyCount || (Array.isArray(comment.replies) ? comment.replies.length : 0)
      }));
      
      setUserComments(processedUserComments);
    } catch (err) {
      console.error('Error loading user comments:', err);
    }
  }, [activeLesson, id, user]);

  // Load comments when lesson changes
  useEffect(() => {
    if (activeLesson && course) {
      loadComments(1);
      loadUserComments();
    }
  }, [activeLesson, course, loadComments, loadUserComments]);

  // Handle manual lesson completion
  const handleToggleComplete = async () => {
    if (!activeLesson || !course) return;
    try {
      const activeId = (activeLesson._id || activeLesson).toString();
      const isCurrentlyCompleted = isLessonCompleted(activeId);

      // Optimistically update local progress state so UI reflects change immediately
      setCourseProgress(prev => {
        if (!prev) return prev;
        const currentCompleted = Array.isArray(prev.completedLessons) ? [...prev.completedLessons] : [];
        let updated;
        if (isCurrentlyCompleted) {
          updated = currentCompleted.filter(id => (id?._id || id || '').toString() !== activeId);
        } else {
          updated = [...currentCompleted, activeId];
        }
        const total = lessonsList.length || 1;
        const newPct = Math.min(100, Math.round((updated.length / total) * 100));
        return {
          ...prev,
          completedLessons: updated,
          progress: newPct
        };
      });

      if (!user) {
        // Guest user: local state is updated optimistically
        return;
      }

      const res = await api.updateVideoProgress(id, activeId, {
        completed: !isCurrentlyCompleted,
        videoProgressPercent: !isCurrentlyCompleted ? 100 : 0,
        chapterId: activeChapter?._id
      });

      // Refresh progress from server
      const progress = await api.getCourseProgress(id);
      if (progress) {
        progress.completedLessons = Array.isArray(progress.completedLessons)
          ? progress.completedLessons.map(i => (i?._id || i).toString())
          : [];
        setCourseProgress(progress);
        setProgressPercent(progress?.progress || 0);
      }

      if (onRefreshUser) onRefreshUser();

      if (!isCurrentlyCompleted && (progress?.progress === 100 || res?.progress === 100)) {
        toast.success('🎉 Congratulations! You have completed all lessons in this course! Your certificate has been issued.');
      }
    } catch (err) {
      console.error('Error toggling lesson completion:', err);
      if (err.status === 401) {
        localStorage.removeItem('token');
        toast.info('Your session expired. Please sign in again to save your progress.');
        navigate(`/auth?next=${encodeURIComponent(`/course/${id}`)}&reason=session_expired`);
        return;
      }
      toast.error('Failed to update lesson completion: ' + (err.message || 'Error'));
    }
  };

  // Handle language change
  const handleLanguageChange = (lang) => {
    setActiveLanguage(lang);
    const langContent = course?.content?.find(c => c.language === lang);
    
    if (langContent?.chapters?.length > 0) {
      const firstLesson = langContent.chapters[0];
      setActiveChapter(firstLesson);
      setActiveLesson(firstLesson);
      setSelectedResourceIndex(0);
    } else {
      setActiveChapter(null);
      setActiveLesson(null);
    }
  };

  // Handle lesson selection
  const handleLessonSelect = (lesson) => {
    if (!lesson) return;
    
    setActiveChapter(lesson);
    setActiveLesson(lesson);
    setSelectedResourceIndex(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle video progress tracking
  const handleVideoProgress = useCallback(async (data) => {
    if (!activeLesson || !course || !user) return;
    
    if (videoProgressTimer) {
      clearTimeout(videoProgressTimer);
    }
    
    const timer = setTimeout(async () => {
      try {
        await api.updateVideoProgress(id, activeLesson._id, {
          videoProgressSeconds: data.currentTime || 0,
          videoDurationSeconds: data.duration || 0,
          videoProgressPercent: data.percent || 0,
          chapterId: activeChapter?._id
        });
        
        const progress = await api.getCourseProgress(id);
        if (progress) {
          progress.completedLessons = Array.isArray(progress.completedLessons) 
            ? progress.completedLessons 
            : [];
          progress.completedChapters = Array.isArray(progress.completedChapters)
            ? progress.completedChapters
            : [];
        }
        setCourseProgress(progress);
        setProgressPercent(progress?.progress || 0);

        if (onRefreshUser) onRefreshUser();
      } catch (err) {
        console.error('Error updating video progress:', err);
      }
    }, 5000);
    
    setVideoProgressTimer(timer);
  }, [activeLesson, activeChapter, course, id, onRefreshUser]);

  // Handle material open tracking
  const handleMaterialOpen = useCallback(async () => {
    if (!activeLesson || !course || !user) return;
    try {
      await api.trackMaterialOpen(id, activeLesson._id);
    } catch (err) {
      console.error('Error tracking material open:', err);
    }
  }, [activeLesson, course, id, user]);

  // Handle comment submission
  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      toast.info('Please sign in or create an account to post comments.');
      return;
    }
    if (!newComment.trim()) return;
    
    try {
      await api.createComment(id, activeLesson._id, {
        text: newComment,
        isQuestion: false
      });
      setNewComment('');
      await loadComments(1);
      await loadUserComments();
    } catch (err) {
      toast.error('Failed to post comment: ' + err.message);
    }
  };

  // Handle reply submission
  const handleReplySubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      toast.info('Please sign in to reply to comments.');
      return;
    }
    if (!replyText.trim() || !replyingTo) return;
    
    try {
      await api.createComment(id, activeLesson._id, {
        text: replyText,
        parentCommentId: replyingTo
      });
      setReplyText('');
      setReplyingTo(null);
      await loadComments(1);
      await loadUserComments();
    } catch (err) {
      toast.error('Failed to post reply: ' + err.message);
    }
  };

  // Handle comment like
  const handleLikeComment = async (commentId) => {
    if (!user) {
      toast.info('Please sign in to like comments.');
      return;
    }
    try {
      await api.toggleLike(commentId);
      await loadComments(commentPage);
      await loadUserComments();
    } catch (err) {
      toast.error('Failed to like comment: ' + err.message);
    }
  };

  // Handle comment delete
  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Are you sure you want to delete this comment?')) return;
    try {
      await api.deleteComment(commentId);
      await loadComments(1);
      await loadUserComments();
    } catch (err) {
      toast.error('Failed to delete comment: ' + err.message);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      localStorage.removeItem('token');
    }
    if (onRefreshUser) onRefreshUser();
    navigate('/');
  };

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (videoProgressTimer) {
        clearTimeout(videoProgressTimer);
      }
    };
  }, [videoProgressTimer]);

  if (loading) {
    return (
      <>
        <NavHeader user={user} onLogout={handleLogout} />
        <LoadingSpinner />
      </>
    );
  }

  if (loadError) {
    return (
      <>
        <NavHeader user={user} onLogout={handleLogout} />
        <div className="container" style={{ padding: '3rem 1rem', maxWidth: '520px', textAlign: 'center' }}>
          <div className="glass-card" style={{ padding: '2rem', borderRadius: '16px' }}>
            <h2 style={{ marginBottom: '0.5rem' }}>Unable to open course</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>{loadError}</p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
                Try Again
              </button>
              <Link to="/dashboard/courses" className="btn btn-secondary">
                Back to My Courses
              </Link>
            </div>
          </div>
        </div>
      </>
    );
  }

  const currentLanguageContent = course?.content?.find(c => c.language === activeLanguage);
  const lessonsList = currentLanguageContent?.chapters || [];

  const isLessonCompleted = (lessonId) => {
    if (!lessonId) return false;
    const strId = (lessonId._id || lessonId).toString();
    const list = courseProgress?.completedLessons;
    if (!list || !Array.isArray(list)) return false;
    return list.some(item => (item?._id || item || '').toString() === strId);
  };

  // Extract all attached materials / documents for the active lesson
  const lessonResources = (() => {
    if (!activeLesson) return [];
    const list = [];
    if (activeLesson.driveLink) {
      const link = activeLesson.driveLink;
      const clean = link.split('?')[0].toLowerCase();
      let type = 'other';
      if (clean.endsWith('.pdf')) type = 'pdf';
      else if (['.xlsx', '.xls', '.csv', '.ods', '.tsv'].some(ext => clean.endsWith(ext))) type = 'sheet';
      else if (['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.bmp'].some(ext => clean.endsWith(ext))) type = 'image';
      else if (['.ppt', '.pptx'].some(ext => clean.endsWith(ext))) type = 'slides';
      else if (['.doc', '.docx', '.txt'].some(ext => clean.endsWith(ext))) type = 'notes';

      list.push({
        title: activeLesson.title ? `${activeLesson.title} - Main File` : 'Lesson Study File',
        link,
        type
      });
    }

    if (Array.isArray(activeLesson.materials)) {
      activeLesson.materials.forEach((m, idx) => {
        const link = m.link || m.url || '';
        if (!link) return;
        const clean = link.split('?')[0].toLowerCase();
        let type = m.type || 'other';
        if (type === 'other' || !type) {
          if (clean.endsWith('.pdf')) type = 'pdf';
          else if (['.xlsx', '.xls', '.csv', '.ods', '.tsv'].some(ext => clean.endsWith(ext))) type = 'sheet';
          else if (['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.bmp'].some(ext => clean.endsWith(ext))) type = 'image';
          else if (['.ppt', '.pptx'].some(ext => clean.endsWith(ext))) type = 'slides';
          else if (['.doc', '.docx', '.txt'].some(ext => clean.endsWith(ext))) type = 'notes';
        }
        list.push({
          title: m.title || `Resource ${idx + 1}`,
          link,
          type
        });
      });
    }
    return list;
  })();

  const getValidToken = () => {
    const t = localStorage.getItem('token');
    return t && t !== 'null' && t !== 'undefined' ? t : '';
  };

  const redirectToLoginForMaterial = (isExpired = false) => {
    localStorage.removeItem('token');
    toast.info(isExpired ? 'Your session expired. Please sign in again.' : 'Please sign in to access course materials.');
    navigate(`/auth?next=${encodeURIComponent(`/course/${id}`)}&reason=${isExpired ? 'session_expired' : 'material_login'}`);
  };

  // Construct secure material download or view URL with auth token for logged in students
  const getSecureMaterialUrl = (rawUrl, isInline = false) => {
    if (!rawUrl) return '';
    const token = getValidToken();
    const base = getMediaUrl(rawUrl);
    if (base.includes('/uploads/materials') || base.includes('/upload/material')) {
      const params = new URLSearchParams();
      if (token) params.set('token', token);
      if (isInline) params.set('inline', 'true');
      const qs = params.toString();
      if (!qs) return base;
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}${qs}`;
    }
    return base;
  };

  const getBundleIcon = (fileType = '') => {
    const t = (fileType || '').toLowerCase();
    if (t === 'zip' || t === 'archive') return '📦';
    if (t === 'pdf') return '📄';
    if (t === 'sheet' || t.includes('xls') || t === 'csv') return '📊';
    if (t === 'code') return '💻';
    if (t === 'slides' || t.includes('ppt')) return '📑';
    return '📁';
  };

  const handleDownloadSecureMaterial = async (rawUrl, title) => {
    const token = getValidToken();
    if (!user && !token && !course?.isFree) {
      redirectToLoginForMaterial(false);
      return;
    }

    const secureUrl = getSecureMaterialUrl(rawUrl, false);
    const isProtectedEndpoint = secureUrl.includes('/upload/material') || secureUrl.includes('/uploads/materials');

    if (!isProtectedEndpoint) {
      const a = document.createElement('a');
      a.href = secureUrl;
      a.download = title || 'material';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    try {
      const res = await fetch(secureUrl, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      if (res.status === 401) {
        const errData = await res.json().catch(() => ({}));
        redirectToLoginForMaterial(errData?.code === 'SESSION_EXPIRED');
        return;
      }
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData?.message || 'Unable to download this material.');
        if (res.status === 403) navigate(`/sale/${id}`);
        return;
      }

      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') || '';
      const fnMatch = disp.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
      const downloadName = fnMatch ? decodeURIComponent(fnMatch[1]) : (title || 'material');
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
    } catch (err) {
      console.error('Material download error:', err);
      toast.error('Download failed. Please check your connection and try again.');
    }
  };

  const handleOpenMaterialTab = (e, rawUrl) => {
    const token = getValidToken();
    if (!user && !token && !course?.isFree) {
      e.preventDefault();
      redirectToLoginForMaterial(false);
    }
  };

  // Helper to render a single comment with its replies
  const renderCommentWithReplies = (comment, isReply = false) => {
    const commentReplies = Array.isArray(comment.replies) ? comment.replies : [];
    
    return (
      <div key={comment._id} className="comment-item" style={{
        marginBottom: isReply ? '0.5rem' : '1rem',
        padding: isReply ? '0.75rem' : '1rem',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
        backgroundColor: comment.isPinned ? 'rgba(79, 70, 229, 0.05)' : 'transparent',
        marginLeft: isReply ? '1.5rem' : '0',
        borderLeft: isReply ? '2px solid var(--border)' : 'none'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
              <strong>{comment.userId?.name || 'Unknown User'}</strong>
              {comment.isPinned && <span style={{ color: 'var(--primary)', fontSize: '0.7rem' }}>📌 Pinned</span>}
              {comment.isQuestion && <span style={{ color: 'var(--secondary)', fontSize: '0.7rem' }}>❓ Question</span>}
              {comment.isResolved && <span style={{ color: '#10b981', fontSize: '0.7rem' }}>✅ Resolved</span>}
            </div>
            <p style={{ margin: '0.25rem 0', lineHeight: '1.6' }}>{comment.text}</p>
            <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
              <span>{new Date(comment.createdAt).toLocaleDateString()}</span>
              <button 
                onClick={() => handleLikeComment(comment._id)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.8rem' }}
              >
                👍 {comment.likeCount || 0}
              </button>
              {!isReply && (
                <button 
                  onClick={() => setReplyingTo(comment._id)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.8rem' }}
                >
                  Reply
                </button>
              )}
              {((comment.userId?._id || comment.userId || '').toString() === (user?._id || user?.id || '').toString() && (user?._id || user?.id)) && (
                <button 
                  onClick={() => handleDeleteComment(comment._id)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: '0.8rem' }}
                >
                  Delete
                </button>
              )}
            </div>
          </div>
          {!isReply && (
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', marginLeft: '1rem' }}>
              {commentReplies.length} replies
            </span>
          )}
        </div>

        {/* Render replies */}
        {!isReply && commentReplies.length > 0 && (
          <div style={{ marginTop: '0.75rem' }}>
            {commentReplies.map(reply => renderCommentWithReplies(reply, true))}
          </div>
        )}
      </div>
    );
  };

  const currentLessonIdx = lessonsList.findIndex(l => (l._id || l) === (activeLesson?._id || activeLesson));
  const prevLesson = currentLessonIdx > 0 ? lessonsList[currentLessonIdx - 1] : null;
  const nextLesson = currentLessonIdx >= 0 && currentLessonIdx < lessonsList.length - 1 ? lessonsList[currentLessonIdx + 1] : null;
  const isAdmin = user?.role === 'admin';
  const isNextLocked = !isAdmin && nextLesson && !isLessonCompleted(activeLesson?._id);

  return (
    <>
      <NavHeader user={user} onLogout={handleLogout} />
      <div className="landing-page" style={{ paddingTop: '0.5rem' }}>
        <div className="container" style={{ flexGrow: 1, paddingBottom: '2.5rem' }}>
          {/* Player top bar: back to My courses, course title, overall progress */}
          <div className="lp-topbar">
            <Link to="/dashboard/courses" className="lp-back"><Icon name="arrow-left" size={16} /> My courses</Link>
            <div className="lp-topbar__title">
              <strong title={course?.title}>{course?.title || 'Course'}</strong>
              <span>{lessonsList.length ? `Lesson ${Math.max(currentLessonIdx, 0) + 1} of ${lessonsList.length}` : 'No lessons yet'}</span>
            </div>
            <div className="lp-topbar__progress">
              <div className="lp-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent} aria-label="Course progress"><span style={{ width: `${progressPercent}%` }} /></div>
              <span>{progressPercent}%</span>
            </div>
          </div>

          <div className="course-viewer-layout lp-layout">
            <section className="player-section">
              {activeLesson ? (
                <>
                  {/* Cinema Video Player or Interactive Document/Sheet/Image Viewer */}
                  <div className="video-wrapper">
                    {activeLesson.videoUrl ? (
                      <iframe
                        ref={iframeRef}
                        src={activeLesson.videoUrl}
                        title={activeLesson.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      ></iframe>
                    ) : lessonResources.length > 0 ? (
                      (() => {
                        const currentRes = lessonResources[selectedResourceIndex] || lessonResources[0];
                        const isPdf = currentRes.type === 'pdf';
                        const isImg = currentRes.type === 'image';
                        const isSheet = currentRes.type === 'sheet';

                        return (
                          <div className="material-cinema-container" style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            background: '#0b0f19',
                            color: '#fff',
                            overflow: 'hidden'
                          }}>
                            {/* Top Resource Bar: selected material selector & download actions */}
                            <div style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '0.45rem 0.75rem',
                              background: 'rgba(15, 23, 42, 0.96)',
                              borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
                              fontSize: '0.8rem',
                              zIndex: 10,
                              gap: '0.5rem'
                            }}>
                              {/* Left: Selected Material display or dropdown selector */}
                              {lessonResources.length > 1 ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0, flex: '1 1 auto' }}>
                                  <span style={{ fontSize: '1.05rem', flexShrink: 0 }}>
                                    {currentRes.type === 'pdf' ? '📄' : currentRes.type === 'sheet' ? '📈' : currentRes.type === 'image' ? '🖼️' : '📁'}
                                  </span>
                                  <select
                                    value={selectedResourceIndex}
                                    onChange={(e) => setSelectedResourceIndex(Number(e.target.value))}
                                    style={{
                                      background: 'rgba(30, 41, 59, 0.95)',
                                      color: '#ffffff',
                                      border: '1px solid rgba(255, 255, 255, 0.25)',
                                      borderRadius: '8px',
                                      padding: '0.25rem 0.5rem',
                                      fontSize: '0.76rem',
                                      fontWeight: '600',
                                      cursor: 'pointer',
                                      maxWidth: '190px',
                                      outline: 'none',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap'
                                    }}
                                    title="Select material to view"
                                  >
                                    {lessonResources.map((res, rIdx) => (
                                      <option key={rIdx} value={rIdx} style={{ background: '#0f172a', color: '#fff' }}>
                                        {res.title} ({res.type.toUpperCase()})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0, flex: '1 1 auto' }}>
                                  <span style={{ fontSize: '1.05rem', flexShrink: 0 }}>
                                    {currentRes.type === 'pdf' ? '📄' : currentRes.type === 'sheet' ? '📈' : currentRes.type === 'image' ? '🖼️' : '📁'}
                                  </span>
                                  <span style={{
                                    fontWeight: '600',
                                    fontSize: '0.78rem',
                                    color: '#f8fafc',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    maxWidth: '200px'
                                  }}>
                                    {currentRes.title}
                                  </span>
                                  <span style={{
                                    fontSize: '0.64rem',
                                    padding: '0.1rem 0.35rem',
                                    background: 'rgba(255,255,255,0.15)',
                                    borderRadius: '4px',
                                    color: '#cbd5e1',
                                    fontWeight: '700',
                                    flexShrink: 0
                                  }}>
                                    {currentRes.type.toUpperCase()}
                                  </span>
                                </div>
                              )}

                              {/* Right: Download & View Tab Actions (Desktop) */}
                              <div className="material-top-actions-desktop" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadSecureMaterial(currentRes.link, currentRes.title)}
                                  className="btn btn-sm btn-primary"
                                  style={{
                                    fontSize: '0.72rem',
                                    padding: '0.25rem 0.55rem',
                                    fontWeight: '600',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem',
                                    whiteSpace: 'nowrap'
                                  }}
                                >
                                  📥 Download
                                </button>
                                <a
                                  href={getSecureMaterialUrl(currentRes.link, true)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => handleOpenMaterialTab(e, currentRes.link)}
                                  className="btn btn-sm"
                                  style={{
                                    fontSize: '0.72rem',
                                    padding: '0.25rem 0.55rem',
                                    background: 'rgba(255, 255, 255, 0.16)',
                                    color: '#ffffff',
                                    border: '1px solid rgba(255, 255, 255, 0.3)',
                                    borderRadius: '8px',
                                    fontWeight: '600',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem',
                                    textDecoration: 'none',
                                    whiteSpace: 'nowrap'
                                  }}
                                >
                                  ↗ View Tab
                                </a>
                              </div>
                            </div>

                            {/* Material Body */}
                            <div style={{ flex: 1, position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
                              {isPdf ? (
                                <iframe
                                  src={getSecureMaterialUrl(currentRes.link, true)}
                                  title={currentRes.title}
                                  style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
                                />
                              ) : isImg ? (
                                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                                  <img
                                    src={getSecureMaterialUrl(currentRes.link, true)}
                                    alt={currentRes.title}
                                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: '8px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }}
                                  />
                                </div>
                              ) : isSheet ? (
                                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem', background: 'radial-gradient(circle at 50% 40%, #1e293b 0%, #0f172a 100%)' }}>
                                  <div style={{ textAlign: 'center', maxWidth: '480px' }}>
                                    <div style={{ width: '60px', height: '60px', borderRadius: '16px', background: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', margin: '0 auto 0.75rem auto' }}>
                                      📈
                                    </div>
                                    <span className="badge" style={{ background: '#10b981', color: '#fff', fontSize: '0.72rem', padding: '0.2rem 0.6rem', borderRadius: '20px', fontWeight: '700' }}>
                                      EXCEL / CSV SPREADSHEET
                                    </span>
                                    <h3 style={{ fontSize: '1.2rem', fontWeight: '700', margin: '0.75rem 0 0.5rem 0', color: '#fff' }}>
                                      {currentRes.title}
                                    </h3>
                                    <p style={{ color: '#94a3b8', fontSize: '0.85rem', lineHeight: '1.6', marginBottom: '1.25rem' }}>
                                      This practical lesson includes workbook spreadsheets. Download or open below to complete the exercises.
                                    </p>
                                    <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadSecureMaterial(currentRes.link, currentRes.title)}
                                        className="btn btn-primary btn-sm"
                                        style={{ padding: '0.5rem 1.25rem', fontSize: '0.85rem', fontWeight: '600' }}
                                      >
                                        📥 Download Sheet
                                      </button>
                                      {currentRes.link.includes('drive.google.com') && (
                                        <a
                                          href={currentRes.link}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="btn btn-secondary btn-sm"
                                          style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
                                        >
                                          ↗ Open in Sheets
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem', background: 'radial-gradient(circle at 50% 40%, #1e293b 0%, #0f172a 100%)' }}>
                                  <div style={{ textAlign: 'center', maxWidth: '480px' }}>
                                    <div style={{ width: '60px', height: '60px', borderRadius: '16px', background: 'rgba(67, 56, 202, 0.15)', border: '1px solid rgba(67, 56, 202, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', margin: '0 auto 0.75rem auto' }}>
                                      📑
                                    </div>
                                    <span className="badge" style={{ background: 'var(--primary)', color: '#fff', fontSize: '0.72rem', padding: '0.2rem 0.6rem', borderRadius: '20px', fontWeight: '700' }}>
                                      STUDY MATERIAL FILE
                                    </span>
                                    <h3 style={{ fontSize: '1.2rem', fontWeight: '700', margin: '0.75rem 0 0.5rem 0', color: '#fff' }}>
                                      {currentRes.title}
                                    </h3>
                                    <p style={{ color: '#94a3b8', fontSize: '0.85rem', lineHeight: '1.6', marginBottom: '1.25rem' }}>
                                      Download or view the study resource file below.
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadSecureMaterial(currentRes.link, currentRes.title)}
                                      className="btn btn-primary btn-sm"
                                      style={{ padding: '0.5rem 1.25rem', fontSize: '0.85rem', fontWeight: '600' }}
                                    >
                                      📥 Download File
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Bottom Attached Bar: Small buttons attached to viewing screen on mobile */}
                            <div className="material-bottom-bar-attached" style={{
                              display: 'flex',
                              justifyContent: 'flex-end',
                              alignItems: 'center',
                              padding: '0.3rem 0.65rem',
                              background: 'rgba(15, 23, 42, 0.96)',
                              borderTop: '1px solid rgba(255, 255, 255, 0.12)',
                              gap: '0.35rem',
                              zIndex: 10
                            }}>
                              <button
                                type="button"
                                onClick={() => handleDownloadSecureMaterial(currentRes.link, currentRes.title)}
                                className="btn btn-sm btn-primary"
                                style={{
                                  fontSize: '0.72rem',
                                  padding: '0.22rem 0.55rem',
                                  fontWeight: '600',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                  whiteSpace: 'nowrap',
                                  borderRadius: '6px'
                                }}
                              >
                                📥 Download
                              </button>
                              <a
                                href={getSecureMaterialUrl(currentRes.link, true)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => handleOpenMaterialTab(e, currentRes.link)}
                                className="btn btn-sm"
                                style={{
                                  fontSize: '0.72rem',
                                  padding: '0.22rem 0.55rem',
                                  background: 'rgba(255, 255, 255, 0.16)',
                                  color: '#ffffff',
                                  border: '1px solid rgba(255, 255, 255, 0.3)',
                                  borderRadius: '6px',
                                  fontWeight: '600',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                  textDecoration: 'none',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                ↗ View Tab
                              </a>
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <div style={{ 
                        position: 'absolute', 
                        top: 0, 
                        left: 0, 
                        width: '100%', 
                        height: '100%', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center',
                        color: '#fff',
                        background: 'linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%)',
                        padding: '2rem',
                        textAlign: 'center'
                      }}>
                        <div style={{ maxWidth: '500px' }}>
                          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📖</div>
                          <span className="badge" style={{ background: 'rgba(255, 255, 255, 0.15)', color: '#fff', fontSize: '0.72rem', padding: '0.2rem 0.65rem', borderRadius: '20px', fontWeight: '600' }}>
                            LECTURE & READING MODULE
                          </span>
                          <h2 style={{ fontSize: '1.3rem', fontWeight: '700', margin: '0.6rem 0 0.4rem 0', color: '#fff' }}>
                            {activeLesson.title}
                          </h2>
                          <p style={{ color: '#cbd5e1', fontSize: '0.88rem', lineHeight: '1.6', marginBottom: '1rem' }}>
                            {activeLesson.description || 'Review the lesson curriculum details below.'}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3 Nav Buttons: Single line on all screen sizes */}
                  <div className="lesson-nav-bar-container">
                    <button
                      type="button"
                      onClick={() => prevLesson && handleLessonSelect(prevLesson)}
                      disabled={!prevLesson}
                      className="btn btn-secondary lesson-nav-btn prev-btn"
                      title="Previous lesson"
                    >
                      <Icon name="arrow-left" size={16} /> Prev
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleComplete}
                      className={`btn lesson-nav-btn complete-btn ${isLessonCompleted(activeLesson._id) ? 'is-completed' : 'not-completed'}`}
                    >
                      {isLessonCompleted(activeLesson._id) ? <><Icon name="check-circle" size={16} /> Completed</> : <><Icon name="check" size={16} /> Mark as complete</>}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!nextLesson) return;
                        if (isNextLocked) {
                          toast.info('🔒 Next Lesson Locked: Please mark the current lesson as complete to unlock.');
                          return;
                        }
                        handleLessonSelect(nextLesson);
                      }}
                      disabled={!nextLesson}
                      className={`btn lesson-nav-btn next-btn ${isNextLocked ? 'btn-secondary is-locked' : 'btn-primary'}`}
                      title={isNextLocked ? 'Complete current lesson to unlock next' : 'Next lesson'}
                    >
                      Next {isNextLocked ? <Icon name="lock" size={15} label="locked" /> : <Icon name="arrow-right" size={16} />}
                    </button>
                  </div>

                  {/* Lesson Meta Header */}
                  <div className="learn-details" style={{ marginTop: '0.5rem' }}>
                    <div style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'flex-start', 
                      marginBottom: '0.75rem', 
                      flexWrap: 'wrap', 
                      gap: '0.75rem' 
                    }}>
                      <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
                          <span className="badge" style={{ 
                            background: 'var(--primary)',
                            color: '#fff',
                            padding: '0.2rem 0.65rem',
                            borderRadius: '40px',
                            fontSize: '0.75rem',
                            fontWeight: '600'
                          }}>
                            ⏱️ {activeLesson.duration ? (activeLesson.duration.toLowerCase().includes('m') ? activeLesson.duration : `${activeLesson.duration} mins`) : 'Video Lesson'}
                          </span>
                          {currentLessonIdx >= 0 && (
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                              Lesson {currentLessonIdx + 1} of {lessonsList.length}
                            </span>
                          )}
                        </div>
                        <h1 className="learn-title" style={{ 
                          fontSize: 'clamp(1.25rem, 2.5vw, 1.65rem)', 
                          fontWeight: '700', 
                          margin: 0,
                          lineHeight: '1.3',
                          wordBreak: 'break-word'
                        }}>
                          {activeLesson.title}
                        </h1>
                      </div>
                    </div>

                    <p className="learn-desc" style={{ 
                      color: 'var(--text-secondary)', 
                      fontSize: '0.98rem', 
                      lineHeight: '1.7',
                      margin: '0.5rem 0 1rem 0'
                    }}>
                      {activeLesson.description || 'No description provided for this lesson.'}
                    </p>

                    {/* Navigation Bar under Course Description */}
                    <div className="viewer-tabs-nav">
                      <button
                        type="button"
                        onClick={() => setActiveViewerTab('chapters')}
                        className={`viewer-tab-btn ${activeViewerTab === 'chapters' ? 'active' : ''}`}
                      >
                        <span className="tab-icon">📑</span>
                        <span className="tab-title">Curriculum</span>
                        <span className="tab-pill-badge">{lessonsList.length}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveViewerTab('resources')}
                        className={`viewer-tab-btn ${activeViewerTab === 'resources' ? 'active' : ''}`}
                      >
                        <span className="tab-icon">📂</span>
                        <span className="tab-title">Materials</span>
                        {lessonResources.length > 0 && (
                          <span className="tab-pill-badge">{lessonResources.length}</span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveViewerTab('discussion')}
                        className={`viewer-tab-btn ${activeViewerTab === 'discussion' ? 'active' : ''}`}
                      >
                        <span className="tab-icon">💬</span>
                        <span className="tab-title">Discussion & Q&A</span>
                        {comments.length > 0 && <span className="tab-pill-badge">{comments.length}</span>}
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveViewerTab('followup')}
                        className={`viewer-tab-btn ${activeViewerTab === 'followup' ? 'active' : ''}`}
                      >
                        <span className="tab-icon">🚀</span>
                        <span className="tab-title">Follow-up Paths</span>
                        {course?.continuationCourses?.length > 0 && (
                          <span className="tab-pill-badge highlight">{course.continuationCourses.length}</span>
                        )}
                      </button>
                    </div>

                    {/* Tab 1: Chapters & Curriculum */}
                    {activeViewerTab === 'chapters' && (
                      <div className="viewer-tab-pane" style={{ animation: 'fadeIn 0.2s ease' }}>
                        {/* Course Progress & Language Header Card */}
                        <div className="glass-card" style={{ padding: '1.25rem', marginBottom: '1.25rem', borderRadius: '12px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                            {/* Course Progress */}
                            <div style={{ flex: '1 1 260px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                                <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>Course Completion</span>
                                <span style={{ fontWeight: '700', color: 'var(--primary)' }}>{progressPercent}%</span>
                              </div>
                              <div style={{ height: '8px', background: 'var(--border-color)', borderRadius: '6px', overflow: 'hidden' }}>
                                <div style={{ 
                                  width: `${progressPercent}%`, 
                                  height: '100%', 
                                  background: 'linear-gradient(90deg, var(--primary), #8b5cf6)', 
                                  borderRadius: '6px', 
                                  transition: 'width 0.4s ease' 
                                }}></div>
                              </div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                                {courseProgress?.completedLessons?.length || 0} of {lessonsList.length} lessons finished
                                {progressPercent === 100 && (
                                  <span style={{ marginLeft: '0.5rem', color: '#10b981', fontWeight: '600' }}>
                                    🏆 All Lessons Completed!
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Language Version Selector */}
                            {course?.languages && course.languages.length > 1 && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                  Language:
                                </span>
                                {course.languages.map(lang => (
                                  <button
                                    key={lang}
                                    type="button"
                                    className={`btn btn-sm ${activeLanguage === lang ? 'btn-primary' : 'btn-secondary'}`}
                                    onClick={() => handleLanguageChange(lang)}
                                    style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem', borderRadius: '20px' }}
                                  >
                                    {lang}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Interactive Lesson List */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                          {lessonsList && lessonsList.length > 0 ? (
                            lessonsList.map((lesson, idx) => {
                              const isActive = activeLesson && activeLesson._id === lesson._id;
                              const isCompleted = isLessonCompleted(lesson._id);
                              // Chapter Drip Gating: Lesson 0 is unlocked; lesson N requires lesson N-1 completed
                              const isLocked = !isAdmin && idx > 0 && !isLessonCompleted(lessonsList[idx - 1]._id);

                              return (
                                <div
                                  key={lesson._id || idx}
                                  className={`lesson-card-item ${isActive ? 'active' : ''} ${isLocked ? 'locked' : ''}`}
                                  onClick={() => {
                                    if (isLocked) {
                                      toast.info('🔒 Lesson Locked: Please finish and mark the previous lesson as complete to unlock this chapter.');
                                      return;
                                    }
                                    handleLessonSelect(lesson);
                                  }}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0.9rem 1.15rem',
                                    borderRadius: '12px',
                                    border: isActive ? '2px solid var(--primary)' : '1px solid var(--border-color)',
                                    background: isActive 
                                      ? 'rgba(67, 56, 202, 0.08)' 
                                      : (isLocked ? 'rgba(15, 23, 42, 0.02)' : 'var(--bg-card)'),
                                    cursor: isLocked ? 'not-allowed' : 'pointer',
                                    opacity: isLocked ? 0.6 : 1,
                                    gap: '1rem',
                                    flexWrap: 'wrap'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: '1 1 240px', minWidth: 0 }}>
                                    <div style={{
                                      width: '32px',
                                      height: '32px',
                                      borderRadius: '50%',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: '0.8rem',
                                      fontWeight: '700',
                                      flexShrink: 0,
                                      background: isCompleted ? '#10b981' : (isActive ? 'var(--primary)' : 'var(--border-color)'),
                                      color: (isCompleted || isActive) ? '#fff' : 'var(--text-muted)'
                                    }}>
                                      {isCompleted ? '✓' : (isLocked ? '🔒' : (idx + 1))}
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{
                                        fontSize: '0.95rem',
                                        fontWeight: isActive ? '700' : '500',
                                        color: isActive ? 'var(--primary)' : 'var(--text-primary)',
                                        wordBreak: 'break-word',
                                        lineHeight: '1.4'
                                      }}>
                                        {lesson.title || `Lesson ${idx + 1}`}
                                      </div>
                                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <span>⏱️ {lesson.duration || 'Video'}</span>
                                        {isLocked && <span style={{ color: '#ef4444' }}>• Prerequisite required</span>}
                                        {isActive && <span style={{ color: 'var(--primary)', fontWeight: '600' }}>• Currently Watching</span>}
                                      </div>
                                    </div>
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                                    {isCompleted && (
                                      <span style={{
                                        fontSize: '0.75rem',
                                        fontWeight: '600',
                                        color: '#10b981',
                                        background: 'rgba(16, 185, 129, 0.1)',
                                        padding: '0.25rem 0.65rem',
                                        borderRadius: '20px'
                                      }}>
                                        ✓ Completed
                                      </span>
                                    )}
                                    {isActive && (
                                      <span style={{
                                        fontSize: '0.75rem',
                                        fontWeight: '600',
                                        color: 'var(--primary)',
                                        background: 'rgba(67, 56, 202, 0.12)',
                                        padding: '0.25rem 0.65rem',
                                        borderRadius: '20px'
                                      }}>
                                        ▶ Playing
                                      </span>
                                    )}
                                    {!isActive && !isLocked && !isCompleted && (
                                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                        Play →
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <div className="glass-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                              No lessons found for this language version.
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Tab 2: Study Materials, Worksheets & Resource Bundles */}
                    {activeViewerTab === 'resources' && (
                      <div className="viewer-tab-pane" style={{ animation: 'fadeIn 0.2s ease', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                        {/* Section A: Course Resource Bundles (Full Project ZIP, Templates & Data Sheets) */}
                        {course?.resourceBundles && course.resourceBundles.length > 0 && (
                          <div className="glass-card" style={{ padding: '1.75rem', borderRadius: '16px', border: '1px solid rgba(67, 56, 202, 0.25)', background: 'linear-gradient(180deg, rgba(67, 56, 202, 0.03) 0%, var(--card-bg, #fff) 100%)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                              <h3 style={{ fontSize: '1.25rem', fontWeight: '800', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
                                <span>📦</span> Course Resource Bundles (.ZIP, Sheets & Guides)
                              </h3>
                              <span style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem', borderRadius: '20px', background: 'rgba(67, 56, 202, 0.1)', color: 'var(--color-primary)', fontWeight: '700' }}>
                                {course.resourceBundles.length} Bundle{course.resourceBundles.length > 1 ? 's' : ''} Included
                              </span>
                            </div>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: '1.6', marginBottom: '1.25rem' }}>
                              Complete downloadable package files, starter code zip archives, Excel/Google sheets, templates, and reference assets for this entire course.
                            </p>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                              {course.resourceBundles.map((bundle, bIdx) => {
                                const isViewable = ['pdf', 'sheet', 'notes', 'slides'].includes(bundle.fileType?.toLowerCase());
                                return (
                                  <div
                                    key={bundle._id || bIdx}
                                    style={{
                                      padding: '1.15rem',
                                      borderRadius: '12px',
                                      background: 'var(--background-white, #fff)',
                                      border: '1px solid var(--border, #e2e8f0)',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      justifyContent: 'space-between',
                                      boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                                      transition: 'transform 0.15s ease, box-shadow 0.15s ease'
                                    }}
                                  >
                                    <div>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                        <span style={{ fontSize: '1.75rem' }}>{getBundleIcon(bundle.fileType)}</span>
                                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                                          <span style={{ fontSize: '0.7rem', fontWeight: '700', textTransform: 'uppercase', padding: '0.15rem 0.5rem', borderRadius: '6px', background: '#e0e7ff', color: '#4338ca' }}>
                                            {bundle.fileType || 'ZIP'}
                                          </span>
                                          {bundle.fileSize && (
                                            <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem', borderRadius: '6px', background: '#f1f5f9', color: '#64748b' }}>
                                              {bundle.fileSize}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      <h4 style={{ fontSize: '0.95rem', fontWeight: '700', margin: '0 0 0.35rem 0', color: 'var(--text-primary)' }}>
                                        {bundle.title}
                                      </h4>
                                      {bundle.description && (
                                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0 0 1rem 0', lineHeight: '1.5' }}>
                                          {bundle.description}
                                        </p>
                                      )}
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed var(--border, #e2e8f0)' }}>
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadSecureMaterial(bundle.fileUrl, bundle.title)}
                                        className="btn btn-primary btn-sm"
                                        style={{ flex: 1, fontSize: '0.8rem', padding: '0.45rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
                                      >
                                        📥 Download Bundle
                                      </button>
                                      {isViewable && (
                                        <a
                                          href={getSecureMaterialUrl(bundle.fileUrl, true)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={(e) => handleOpenMaterialTab(e, bundle.fileUrl)}
                                          className="btn btn-secondary btn-sm"
                                          style={{ fontSize: '0.8rem', padding: '0.45rem 0.75rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                        >
                                          ↗
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Section B: Lesson Study Materials & Worksheets */}
                        <div className="glass-card" style={{ padding: '1.75rem', borderRadius: '16px' }}>
                          <h3 style={{ fontSize: '1.2rem', fontWeight: '700', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span>📂</span> Lesson Study Materials & Worksheets
                          </h3>
                          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.6', marginBottom: '1.25rem' }}>
                            Reference materials, project source files, spreadsheets, notes and cheatsheets for <strong>{activeLesson?.title}</strong>.
                          </p>

                          {lessonResources.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                              {lessonResources.map((mat, i) => (
                                <div
                                  key={i}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0.85rem 1.15rem',
                                    borderRadius: '12px',
                                    background: 'var(--background-white, #fff)',
                                    border: '1px solid var(--border, #e2e8f0)',
                                    gap: '0.75rem',
                                    flexWrap: 'wrap',
                                    boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                                    <span style={{ fontSize: '1.4rem' }}>
                                      {getBundleIcon(mat.type)}
                                    </span>
                                    <div>
                                      <div style={{ fontWeight: '600', fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                                        {mat.title}
                                      </div>
                                      <span className="badge" style={{ fontSize: '0.68rem', padding: '0.15rem 0.5rem', background: '#f1f5f9', color: '#475569', borderRadius: '6px' }}>
                                        {mat.type.toUpperCase()}
                                      </span>
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadSecureMaterial(mat.link, mat.title)}
                                      className="btn btn-primary btn-sm"
                                      style={{ fontSize: '0.8rem', padding: '0.4rem 0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                                    >
                                      📥 Download
                                    </button>
                                    <a
                                      href={getSecureMaterialUrl(mat.link, true)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => handleOpenMaterialTab(e, mat.link)}
                                      className="btn btn-secondary btn-sm"
                                      style={{ fontSize: '0.8rem', padding: '0.4rem 0.85rem' }}
                                    >
                                      ↗ View
                                    </a>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)' }}>
                              <p>No downloadable materials currently uploaded for this lesson.</p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Tab 3: Discussion & Q&A */}
                    {activeViewerTab === 'discussion' && (
                      <div className="viewer-tab-pane" style={{ animation: 'fadeIn 0.2s ease' }}>
                        <div style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center',
                          marginBottom: '1rem',
                          borderBottom: '1px solid var(--border-color)',
                          paddingBottom: '0.75rem',
                          flexWrap: 'wrap',
                          gap: '0.5rem'
                        }}>
                          <div>
                            <h3 style={{ fontSize: '1.25rem', fontWeight: '700', margin: 0 }}>💬 Questions & Discussion</h3>
                            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                              Discuss concepts and ask instructor questions for this lesson.
                            </p>
                          </div>

                          {/* Sub Tabs: Public vs My */}
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button
                              type="button"
                              onClick={() => setCommentTab('public')}
                              style={{
                                padding: '0.4rem 0.85rem',
                                background: commentTab === 'public' ? 'rgba(67, 56, 202, 0.12)' : 'transparent',
                                border: '1px solid',
                                borderColor: commentTab === 'public' ? 'var(--primary)' : 'var(--border-color)',
                                borderRadius: '20px',
                                color: commentTab === 'public' ? 'var(--primary)' : 'var(--text-muted)',
                                cursor: 'pointer',
                                fontWeight: commentTab === 'public' ? '600' : '400',
                                fontSize: '0.85rem'
                              }}
                            >
                              Public Discussion
                            </button>
                            <button
                              type="button"
                              onClick={() => setCommentTab('my')}
                              style={{
                                padding: '0.4rem 0.85rem',
                                background: commentTab === 'my' ? 'rgba(67, 56, 202, 0.12)' : 'transparent',
                                border: '1px solid',
                                borderColor: commentTab === 'my' ? 'var(--primary)' : 'var(--border-color)',
                                borderRadius: '20px',
                                color: commentTab === 'my' ? 'var(--primary)' : 'var(--text-muted)',
                                cursor: 'pointer',
                                fontWeight: commentTab === 'my' ? '600' : '400',
                                fontSize: '0.85rem'
                              }}
                            >
                              My Questions & Replies
                            </button>
                          </div>
                        </div>

                        {/* Comment Form - In Public tab */}
                        {commentTab === 'public' && (
                          <form onSubmit={handleCommentSubmit} style={{ marginBottom: '1.5rem' }}>
                            <textarea
                              value={newComment}
                              onChange={(e) => setNewComment(e.target.value)}
                              placeholder="Ask a question or share your insights on this lesson..."
                              style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                padding: '0.85rem',
                                borderRadius: '12px',
                                border: '1px solid var(--border-color)',
                                backgroundColor: 'var(--background)',
                                color: 'var(--text-primary)',
                                minHeight: '80px',
                                resize: 'vertical',
                                fontFamily: 'inherit',
                                fontSize: '0.95rem'
                              }}
                            />
                            <button type="submit" className="btn btn-primary" style={{ marginTop: '0.5rem', padding: '0.5rem 1.25rem' }}>
                              Post Question / Comment
                            </button>
                          </form>
                        )}

                        {/* Reply Form */}
                        {replyingTo && (
                          <div style={{ 
                            marginBottom: '1.5rem', 
                            padding: '1rem', 
                            border: '1px solid var(--border-color)', 
                            borderRadius: '12px',
                            backgroundColor: 'var(--background)'
                          }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                              <span style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>Replying to comment</span>
                              <button 
                                type="button"
                                onClick={() => setReplyingTo(null)} 
                                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.9rem' }}
                              >
                                Cancel
                              </button>
                            </div>
                            <form onSubmit={handleReplySubmit}>
                              <textarea
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Write your reply..."
                                style={{
                                  width: '100%',
                                  boxSizing: 'border-box',
                                  padding: '0.75rem',
                                  borderRadius: '8px',
                                  border: '1px solid var(--border-color)',
                                  backgroundColor: 'var(--background-white)',
                                  color: 'var(--text-primary)',
                                  minHeight: '60px',
                                  resize: 'vertical',
                                  fontFamily: 'inherit',
                                  fontSize: '0.95rem'
                                }}
                              />
                              <button type="submit" className="btn btn-primary btn-sm" style={{ marginTop: '0.5rem' }}>
                                Post Reply
                              </button>
                            </form>
                          </div>
                        )}

                        {/* Comment Threads */}
                        {commentTab === 'public' ? (
                          <>
                            {commentsLoading && commentPage === 1 ? (
                              <div style={{ textAlign: 'center', padding: '2rem' }}>
                                <div className="logo-text" style={{ animation: 'pulse 1.5s infinite' }}>Loading comments...</div>
                              </div>
                            ) : (
                              <>
                                {comments.length === 0 ? (
                                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                                    No questions or discussions yet. Be the first to start the conversation!
                                  </div>
                                ) : (
                                  comments.map(comment => renderCommentWithReplies(comment))
                                )}
                                
                                {commentPage < totalCommentPages && (
                                  <button 
                                    type="button"
                                    onClick={() => loadComments(commentPage + 1)}
                                    className="btn btn-secondary"
                                    style={{ width: '100%', marginTop: '1rem' }}
                                    disabled={commentsLoading}
                                  >
                                    {commentsLoading ? 'Loading...' : 'Load More Comments'}
                                  </button>
                                )}
                              </>
                            )}
                          </>
                        ) : (
                          <>
                            {userComments.length === 0 ? (
                              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                                You haven't made any comments or replies yet.
                              </div>
                            ) : (
                              userComments.map(comment => renderCommentWithReplies(comment))
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* Tab 3: Follow-up & Next Steps ("with follow up screen at last") */}
                    {activeViewerTab === 'followup' && (
                      <div className="viewer-tab-pane" style={{ animation: 'fadeIn 0.2s ease' }}>
                        <div style={{ marginBottom: '1.25rem' }}>
                          <h3 style={{ fontSize: '1.25rem', fontWeight: '700', margin: '0 0 0.35rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span>🚀</span> Follow-up & Next Step Programs
                          </h3>
                          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                            Upgrade your skillset with our mapped continuation pathways designed to take your practical knowledge to the next level.
                          </p>
                        </div>

                        {course?.continuationCourses && course.continuationCourses.length > 0 ? (
                          <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                            gap: '1.25rem'
                          }}>
                            {course.continuationCourses.map(nextC => (
                              <div
                                key={nextC._id || nextC}
                                className="glass-card"
                                style={{
                                  borderRadius: '16px',
                                  border: '1px solid rgba(168, 85, 247, 0.35)',
                                  background: 'linear-gradient(135deg, rgba(67, 56, 202,0.06), rgba(168,85,247,0.08))',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  justifyContent: 'space-between',
                                  minWidth: 0,
                                  overflow: 'hidden'
                                }}
                              >
                                {nextC.thumbnail && (
                                  <div style={{ width: '100%', height: '140px', overflow: 'hidden', background: '#0f172a' }}>
                                    <img
                                      src={getMediaUrl(nextC.thumbnail) || FALLBACK_COURSE_THUMBNAIL}
                                      alt={nextC.title || 'Course thumbnail'}
                                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                      onError={(e) => {
                                        e.target.onerror = null;
                                        e.target.src = FALLBACK_COURSE_THUMBNAIL;
                                      }}
                                    />
                                  </div>
                                )}
                                <div style={{ padding: '1.25rem' }}>
                                  <div style={{
                                    display: 'inline-block',
                                    fontSize: '0.75rem',
                                    fontWeight: '700',
                                    color: '#7c3aed',
                                    background: 'rgba(124, 58, 237, 0.1)',
                                    padding: '0.25rem 0.65rem',
                                    borderRadius: '20px',
                                    marginBottom: '0.75rem'
                                  }}>
                                    Recommended Next Step
                                  </div>
                                  <h4 style={{
                                    fontSize: '1.15rem',
                                    fontWeight: '700',
                                    margin: '0 0 0.5rem 0',
                                    color: 'var(--text-primary)',
                                    lineHeight: '1.4',
                                    wordBreak: 'break-word',
                                    overflowWrap: 'break-word'
                                  }}>
                                    {nextC.title || 'Advanced Masterclass'}
                                  </h4>
                                  <p style={{
                                    fontSize: '0.85rem',
                                    color: 'var(--text-secondary)',
                                    lineHeight: '1.5',
                                    margin: '0 0 1.25rem 0'
                                  }}>
                                    {nextC.subtitle || nextC.description?.substring(0, 110) || 'Step-by-step follow-up curriculum mapped to accelerate your practical implementation.'}
                                  </p>

                                  <Link
                                    to={`/sale/${nextC._id || nextC}`}
                                    className="btn btn-primary"
                                    style={{
                                      width: '100%',
                                      boxSizing: 'border-box',
                                      textAlign: 'center',
                                      justifyContent: 'center',
                                      padding: '0.65rem 1rem',
                                      borderRadius: '10px',
                                      fontWeight: '600',
                                      fontSize: '0.9rem',
                                      textDecoration: 'none',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.4rem',
                                      wordBreak: 'break-word'
                                    }}
                                  >
                                    <span>Explore Program</span> →
                                  </Link>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center', borderRadius: '16px' }}>
                            <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🎓</div>
                            <h4 style={{ fontSize: '1.2rem', marginBottom: '0.5rem' }}>You're On The Right Track!</h4>
                            <p style={{ color: 'var(--text-secondary)', maxWidth: '480px', margin: '0 auto 1.5rem auto', fontSize: '0.9rem', lineHeight: '1.6' }}>
                              You are currently studying the main curriculum. Complete all chapters to earn your verified certificate. Check our course catalog for complementary programs.
                            </p>
                            <Link to="/all-courses" className="btn btn-secondary" style={{ textDecoration: 'none' }}>
                              Browse All Available Courses
                            </Link>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="glass-card" style={{ padding: '3rem', textAlign: 'center' }}>
                  <h3>No lessons loaded</h3>
                  <p style={{ color: 'var(--text-secondary)' }}>Please select a lesson to start studying.</p>
                </div>
              )}
            </section>
            {lessonsList.length > 0 && (
              <LessonOutline
                lessons={lessonsList}
                activeId={activeLesson?._id}
                isCompleted={isLessonCompleted}
                isAdmin={isAdmin}
                progress={progressPercent}
                onSelect={handleLessonSelect}
                onLocked={() => toast.info('Finish and mark the previous lesson as complete to unlock this one.')}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}