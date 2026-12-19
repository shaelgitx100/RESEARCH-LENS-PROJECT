import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, CircleHelp, Plus, Search, X } from 'lucide-react';
import { FAQ_CATEGORIES, FAQ_ITEMS, type FAQItem } from './faqData';
import './faq.css';

const FAQ_TITLE_PREFIX = 'Questions that lead to ';
const FAQ_TITLE_ACCENT = 'discovery.';
const FAQ_TITLE_FULL = `${FAQ_TITLE_PREFIX}${FAQ_TITLE_ACCENT}`;

interface FAQSectionProps {
  onGetStarted: () => void;
}

export default function FAQSection({ onGetStarted }: FAQSectionProps) {
  const reducedMotion = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);
  const [typedLength, setTypedLength] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>(FAQ_CATEGORIES[0].id);
  const [openId, setOpenId] = useState<string | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      setTypedLength(FAQ_TITLE_FULL.length);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.18 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [reducedMotion]);

  useEffect(() => {
    if (!inView) return;
    if (reducedMotion) {
      setTypedLength(FAQ_TITLE_FULL.length);
      return;
    }
    if (typedLength >= FAQ_TITLE_FULL.length) return;

    const timer = window.setTimeout(() => {
      setTypedLength((prev) => Math.min(FAQ_TITLE_FULL.length, prev + 1));
    }, typedLength === 0 ? 180 : 42);
    return () => window.clearTimeout(timer);
  }, [inView, typedLength, reducedMotion]);

  const typedPrefix = FAQ_TITLE_PREFIX.slice(0, Math.min(typedLength, FAQ_TITLE_PREFIX.length));
  const typedAccent =
    typedLength > FAQ_TITLE_PREFIX.length
      ? FAQ_TITLE_ACCENT.slice(0, typedLength - FAQ_TITLE_PREFIX.length)
      : '';
  const isTypingDone = typedLength >= FAQ_TITLE_FULL.length;

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    if (!normalizedQuery) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (item) =>
        item.question.toLowerCase().includes(normalizedQuery) ||
        item.answer.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const groupedCategories = useMemo(() => {
    return FAQ_CATEGORIES.map((category) => ({
      ...category,
      items: filteredItems.filter((item) => item.categoryId === category.id),
    })).filter((group) => group.items.length > 0);
  }, [filteredItems]);

  const visibleItemIds = useMemo(
    () => groupedCategories.flatMap((group) => group.items.map((item) => item.id)),
    [groupedCategories],
  );

  const handleToggle = useCallback((id: string) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);

  const handleCategorySelect = useCallback(
    (categoryId: string) => {
      setActiveCategory(categoryId);
      // If a search query hides this category, clear search so scrolling lands on real content.
      if (
        normalizedQuery &&
        !filteredItems.some((item) => item.categoryId === categoryId)
      ) {
        setSearchQuery('');
      }
      window.requestAnimationFrame(() => {
        const el = document.getElementById(`faq-group-${categoryId}`);
        el?.scrollIntoView({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      });
    },
    [filteredItems, normalizedQuery, reducedMotion],
  );

  const handleAccordionKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, currentId: string) => {
      const idx = visibleItemIds.indexOf(currentId);
      if (idx === -1) return;

      let targetIndex = -1;
      if (event.key === 'ArrowDown') targetIndex = (idx + 1) % visibleItemIds.length;
      else if (event.key === 'ArrowUp') targetIndex = (idx - 1 + visibleItemIds.length) % visibleItemIds.length;
      else if (event.key === 'Home') targetIndex = 0;
      else if (event.key === 'End') targetIndex = visibleItemIds.length - 1;
      else return;

      event.preventDefault();
      const targetId = visibleItemIds[targetIndex];
      triggerRefs.current[targetId]?.focus();
    },
    [visibleItemIds],
  );

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  const renderAccordionItem = (item: FAQItem) => {
    const isOpen = openId === item.id;
    const panelId = `faq-panel-${item.id}`;
    const triggerId = `faq-trigger-${item.id}`;

    return (
      <div
        key={item.id}
        className={`rl-faq-item${isOpen ? ' is-open' : ''}`}
      >
        <h4 className="rl-faq-question-heading">
          <button
            ref={(el) => {
              triggerRefs.current[item.id] = el;
            }}
            id={triggerId}
            type="button"
            className="rl-faq-trigger"
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={() => handleToggle(item.id)}
            onKeyDown={(e) => handleAccordionKeyDown(e, item.id)}
          >
            <span className="rl-faq-trigger-meta" aria-hidden="true">
              {item.number}
            </span>
            <span className="rl-faq-question-text">{item.question}</span>
            <span className={`rl-faq-icon${isOpen ? ' is-open' : ''}`} aria-hidden="true">
              <Plus size={18} strokeWidth={1.9} />
            </span>
          </button>
        </h4>

        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              className="rl-faq-answer-clip"
              initial={reducedMotion ? { opacity: 1, height: 'auto' } : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reducedMotion ? { opacity: 0, height: 0 } : { opacity: 0, height: 0 }}
              transition={
                reducedMotion
                  ? { duration: 0.01 }
                  : { duration: 0.32, ease: [0.22, 1, 0.36, 1] }
              }
            >
              <div className="rl-faq-answer-inner">
                <p>{item.answer}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <section
      ref={sectionRef}
      id="faq"
      className={`rl-section rl-faq-section${inView ? ' is-in-view' : ''}`}
      aria-labelledby="rl-faq-heading"
    >
      <div className="rl-container">
        <div className="rl-faq-layout">
          {/* Left Sticky Editorial Column */}
          <aside className="rl-faq-sidebar">
            <div className="rl-faq-header">
              <div className="rl-eyebrow">
                <span className="rl-eyebrow-dot" aria-hidden="true" />
                RESEARCHLENS KNOWLEDGE CENTER
              </div>
              <h2
                id="rl-faq-heading"
                className="rl-h2 rl-faq-title"
                aria-label={FAQ_TITLE_FULL}
              >
                <span aria-hidden="true">
                  {typedPrefix}
                  {typedAccent && (
                    <span className={`rl-faq-title-accent${isTypingDone ? ' is-drawn' : ''}`}>
                      {typedAccent}
                    </span>
                  )}
                  <span
                    className={`rl-faq-caret${isTypingDone ? ' is-done' : ''}`}
                    aria-hidden="true"
                  />
                </span>
              </h2>
              <p className="rl-lead rl-faq-lead">
                Explore how ResearchLens transforms academic literature into structured knowledge,
                meaningful insights, and new research possibilities.
              </p>
            </div>

            {/* Subtle Orbital Research Network Accent */}
            <div className="rl-faq-orbital" aria-hidden="true">
              <div className="rl-faq-orbit rl-faq-orbit-outer">
                <span className="rl-faq-node rl-faq-node-a" />
                <span className="rl-faq-node rl-faq-node-b" />
              </div>
              <div className="rl-faq-orbit rl-faq-orbit-inner">
                <span className="rl-faq-node rl-faq-node-c" />
              </div>
              <div className="rl-faq-orbit-core" />
              <div className="rl-faq-orbital-caption">
                <span>8 Core Answers</span>
                <span aria-hidden="true">·</span>
                <span>4 Research Pillars</span>
              </div>
            </div>

            {/* Category Navigation */}
            <nav className="rl-faq-nav" aria-label="FAQ categories">
              {FAQ_CATEGORIES.map((category) => {
                const count = FAQ_ITEMS.filter((i) => i.categoryId === category.id).length;
                const matchCount = filteredItems.filter((i) => i.categoryId === category.id).length;
                const isActive = activeCategory === category.id;
                const isDimmed = Boolean(normalizedQuery) && matchCount === 0;

                return (
                  <button
                    key={category.id}
                    type="button"
                    className={`rl-faq-nav-btn${isActive ? ' is-active' : ''}${isDimmed ? ' is-dimmed' : ''}`}
                    onClick={() => handleCategorySelect(category.id)}
                    aria-current={isActive ? 'true' : undefined}
                  >
                    <span className="rl-faq-nav-code">{category.code}</span>
                    <span className="rl-faq-nav-label">{category.title}</span>
                    <span className="rl-faq-nav-count">
                      {normalizedQuery ? matchCount : count}
                    </span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Right Search + Accordion Column */}
          <div className="rl-faq-content">
            <div className="rl-faq-badge-title">
              <CircleHelp size={16} className="rl-faq-badge-icon" aria-hidden="true" />
              <span>RESEARCH LENS FAQ</span>
            </div>

            <div className="rl-faq-search-bar">
              <label className="rl-faq-search-label" htmlFor="rl-faq-search-input">
                <Search size={17} className="rl-faq-search-icon" aria-hidden="true" />
                <input
                  id="rl-faq-search-input"
                  type="search"
                  className="rl-faq-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search your questions..."
                  aria-label="Search frequently asked questions"
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="rl-faq-search-clear"
                    onClick={handleClearSearch}
                    aria-label="Clear FAQ search"
                  >
                    <X size={15} />
                  </button>
                )}
              </label>
              <div className="rl-faq-search-status" aria-live="polite">
                {normalizedQuery
                  ? `${filteredItems.length} of ${FAQ_ITEMS.length} matching`
                  : `${FAQ_ITEMS.length} questions`}
              </div>
            </div>

            {groupedCategories.length === 0 ? (
              <div className="rl-faq-empty" role="status">
                <p>No matching questions found. Try another research-related keyword.</p>
                <button
                  type="button"
                  className="rl-btn rl-btn-secondary rl-faq-empty-btn"
                  onClick={handleClearSearch}
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="rl-faq-groups">
                {groupedCategories.map((group) => (
                  <div
                    key={group.id}
                    id={`faq-group-${group.id}`}
                    className="rl-faq-group"
                  >
                    <div className="rl-faq-group-head">
                      <span className="rl-faq-group-code">{group.code}</span>
                      <h3 className="rl-faq-group-title">{group.title}</h3>
                      <span className="rl-faq-group-line" aria-hidden="true" />
                    </div>
                    <div className="rl-faq-list">
                      {group.items.map(renderAccordionItem)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Closing Conversion CTA */}
        <div className="rl-faq-cta">
          <div className="rl-faq-cta-copy">
            <h3 className="rl-faq-cta-heading">
              Your next research breakthrough starts with a better question.
            </h3>
            <p className="rl-faq-cta-text">
              Explore the literature. Discover the gaps. Develop your next research direction.
            </p>
          </div>
          <div className="rl-faq-cta-actions">
            <motion.a
              href="#platform"
              className="rl-btn rl-btn-primary"
              whileHover={reducedMotion ? undefined : { scale: 1.02, y: -1 }}
              whileTap={reducedMotion ? undefined : { scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              Explore ResearchLens <ArrowRight size={16} />
            </motion.a>
            <motion.button
              type="button"
              className="rl-btn rl-btn-secondary"
              onClick={onGetStarted}
              whileHover={reducedMotion ? undefined : { scale: 1.015, y: -1 }}
              whileTap={reducedMotion ? undefined : { scale: 0.985 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              Start Your Research Journey
            </motion.button>
          </div>
        </div>
      </div>
    </section>
  );
}
