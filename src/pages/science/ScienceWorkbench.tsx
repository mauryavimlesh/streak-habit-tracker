import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import {
  Dna,
  Atom,
  BookOpen,
  Bookmark,
  ExternalLink,
  Search,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Flame,
  ArrowRight,
  ShieldCheck,
  Plus,
  Trash2,
  Layers,
  ChevronRight,
  Info,
  LogIn,
  Cloud,
  FileText,
  Activity,
} from 'lucide-react';
import { triggerHaptic } from '../../lib/haptics';
import {
  fetchAlphaFoldPrediction,
  fetchPubChemCompound,
  searchScientificLiterature,
  saveScienceBookmark,
  deleteScienceBookmark,
  loadScienceBookmarks,
  AlphaFoldPrediction,
  PubChemCompound,
  ScientificArticle,
  ScienceBookmark,
  PlddtBreakdown,
} from '../../lib/scienceService';
import { createHabit } from '../../lib/habitService';
import { SEO } from '../../components/seo/SEO';
import GuestAuthGateModal from '../../components/auth/GuestAuthGateModal';

// Pre-loaded Quick-Try identifiers as strictly required by Science Skill design rules
const QUICK_TRY_PROTEINS = [
  { id: 'P04637', label: 'TP53 (Tumor Suppressor)', gene: 'TP53' },
  { id: 'P00520', label: 'ABL1 (Tyrosine Kinase)', gene: 'ABL1' },
  { id: 'P38398', label: 'BRCA1 (DNA Repair)', gene: 'BRCA1' },
  { id: 'Q9BYF1', label: 'ACE2 (Receptor)', gene: 'ACE2' },
];

const QUICK_TRY_COMPOUNDS = [
  { name: 'Caffeine', tag: 'Alertness & Adenosine Antagonist' },
  { name: 'Dopamine', tag: 'Reward & Motivation Circuit' },
  { name: 'Melatonin', tag: 'Circadian Rhythm Synchronizer' },
  { name: 'Aspirin', tag: 'COX-1/2 Inhibitor' },
  { name: 'Metformin', tag: 'AMPK Activator' },
];

const QUICK_TRY_PAPERS = [
  { q: 'dopamine habit loop neurobiology', label: 'Dopamine & Habit Loop' },
  { q: 'circadian rhythm sleep neurochemistry', label: 'Circadian Regulation' },
  { q: 'cold exposure norepinephrine physiology', label: 'Cold Shock & Focus' },
  { q: 'AlphaFold protein structure prediction', label: 'AlphaFold Deep Learning' },
];

export default function ScienceWorkbench() {
  const navigate = useNavigate();
  const { user, isGuest } = useAuth();

  // Active view tab
  const [activeTab, setActiveTab] = useState<'proteins' | 'chemistry' | 'literature' | 'bookmarks'>('proteins');

  // Search input state
  const [proteinQuery, setProteinQuery] = useState('P04637');
  const [compoundQuery, setCompoundQuery] = useState('Caffeine');
  const [literatureQuery, setLiteratureQuery] = useState('dopamine habit loop neurobiology');

  // Data fetching states
  const [proteinData, setProteinData] = useState<{
    prediction: AlphaFoldPrediction | null;
    plddtEstimate: PlddtBreakdown;
    provenance: string;
  } | null>(null);
  const [compoundData, setCompoundData] = useState<PubChemCompound | null>(null);
  const [literatureResults, setLiteratureResults] = useState<ScientificArticle[]>([]);
  const [bookmarks, setBookmarks] = useState<ScienceBookmark[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Initial load
  useEffect(() => {
    handleSearchProtein('P04637');
    handleSearchCompound('Caffeine');
    handleSearchLiterature('dopamine habit loop neurobiology');
  }, []);

  // Load bookmarks whenever user state changes
  useEffect(() => {
    const currentUid = user?.uid || 'guest';
    loadScienceBookmarks(currentUid).then((b) => setBookmarks(b));

    const handleUpdate = (e: any) => {
      setBookmarks(e.detail || []);
    };
    window.addEventListener('streak_science_bookmarks_updated', handleUpdate);
    return () => window.removeEventListener('streak_science_bookmarks_updated', handleUpdate);
  }, [user]);

  // Protein Search
  const handleSearchProtein = async (idToSearch?: string) => {
    const q = (idToSearch || proteinQuery).trim().toUpperCase();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAlphaFoldPrediction(q);
      setProteinData(res);
      triggerHaptic('tap');
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch protein structure prediction.');
    } finally {
      setLoading(false);
    }
  };

  // Compound Search
  const handleSearchCompound = async (nameToSearch?: string) => {
    const q = (nameToSearch || compoundQuery).trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPubChemCompound(q);
      setCompoundData(res);
      triggerHaptic('tap');
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch chemical compound data.');
    } finally {
      setLoading(false);
    }
  };

  // Literature Search
  const handleSearchLiterature = async (termToSearch?: string) => {
    const q = (termToSearch || literatureQuery).trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const res = await searchScientificLiterature(q, 6);
      setLiteratureResults(res);
      triggerHaptic('tap');
    } catch (err: any) {
      setError(err?.message || 'Failed to retrieve literature from Europe PMC.');
    } finally {
      setLoading(false);
    }
  };

  // Turn into Habit
  const handleConvertToHabit = async (title: string, category: string) => {
    const habitName = `Science: ${title}`;
    try {
      await createHabit({
        userId: user?.uid || 'guest',
        name: habitName,
        category: 'Learning & Science',
        frequencyType: 'daily',
        frequencyValue: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
        targetType: 'binary',
        targetValue: 1,
        color: '#1A73E8',
        icon: 'atom',
      });
      triggerHaptic('success');
      showToast(`Habit "${habitName}" added to daily routine!`);
    } catch (err) {
      showToast('Could not create habit.');
    }
  };

  // Bookmark Target
  const handleSaveBookmark = async (
    category: 'protein' | 'compound' | 'paper',
    title: string,
    identifier: string,
    subtitle?: string,
    meta: Record<string, any> = {}
  ) => {
    const currentUid = user?.uid || 'guest';
    try {
      await saveScienceBookmark(currentUid, {
        category,
        title,
        identifier,
        subtitle,
        meta,
      });
      triggerHaptic('success');
      showToast('Added to your Scientific Notebook!');
    } catch {
      showToast('Failed to save bookmark.');
    }
  };

  const handleDeleteBookmark = async (bId: string) => {
    const currentUid = user?.uid || 'guest';
    try {
      await deleteScienceBookmark(currentUid, bId);
      triggerHaptic('tap');
      showToast('Removed from notebook.');
    } catch {}
  };

  return (
    <div className="min-h-screen bg-[#07090E] text-white pb-32">
      <SEO
        title="Science Workbench & Research Hub | STREAK"
        description="Explore AlphaFold 3D protein structures, PubChem molecular properties, and biomedical literature connected to your habits and streaks."
      />

      {/* Floating Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-[100] px-5 py-2.5 rounded-full bg-[#1A73E8] text-white font-bold text-xs shadow-xl shadow-blue-500/20 flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Banner */}
      <div className="border-b border-white/5 bg-gradient-to-b from-[#0D1527] to-[#07090E] px-4 sm:px-8 pt-8 pb-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-400 text-xs font-semibold uppercase tracking-wider mb-2">
                <Dna className="w-3.5 h-3.5" />
                <span>Google DeepMind Science Skills Suite</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-3">
                <span>Scientific Research Workbench</span>
              </h1>
              <p className="text-xs sm:text-sm text-[#8C94A8] max-w-xl mt-1 leading-relaxed">
                Connect biological mechanisms, molecular pharmacology, and literature citations directly to your daily growth and habits.
              </p>
            </div>

            {/* Cloud Sync & Firebase Auth Status */}
            <div className="flex items-center gap-2 bg-[#101625] border border-[#1E2840] p-2.5 rounded-2xl">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center text-blue-400 shrink-0">
                <Cloud className="w-5 h-5" />
              </div>
              <div className="text-left pr-2">
                <div className="text-[10px] font-bold text-[#8C94A8] uppercase tracking-wider">
                  {user && !user.isAnonymous ? 'Firebase Cloud Active' : 'Guest Exploration'}
                </div>
                <div className="text-xs font-bold text-white">
                  {user && !user.isAnonymous ? (user.displayName || user.email) : 'Local Storage Mode'}
                </div>
              </div>
              {isGuest && (
                <button
                  onClick={() => setIsAuthModalOpen(true)}
                  className="py-1.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all flex items-center gap-1 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sync Google</span>
                </button>
              )}
            </div>
          </div>

          {/* Navigation Sub-Tabs */}
          <div className="flex items-center gap-2 border-b border-white/5 pt-2 overflow-x-auto no-scrollbar">
            <button
              onClick={() => {
                setActiveTab('proteins');
                triggerHaptic('tap');
              }}
              className={`px-4 py-2.5 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'proteins'
                  ? 'border-blue-500 text-blue-400'
                  : 'border-transparent text-[#8C94A8] hover:text-white'
              }`}
            >
              <Dna className="w-4 h-4" />
              <span>Proteins & AlphaFold DB</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('chemistry');
                triggerHaptic('tap');
              }}
              className={`px-4 py-2.5 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'chemistry'
                  ? 'border-blue-500 text-blue-400'
                  : 'border-transparent text-[#8C94A8] hover:text-white'
              }`}
            >
              <Atom className="w-4 h-4" />
              <span>Chemistry & PubChem</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('literature');
                triggerHaptic('tap');
              }}
              className={`px-4 py-2.5 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'literature'
                  ? 'border-blue-500 text-blue-400'
                  : 'border-transparent text-[#8C94A8] hover:text-white'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Biomedical Literature</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('bookmarks');
                triggerHaptic('tap');
              }}
              className={`px-4 py-2.5 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'bookmarks'
                  ? 'border-blue-500 text-blue-400'
                  : 'border-transparent text-[#8C94A8] hover:text-white'
              }`}
            >
              <Bookmark className="w-4 h-4" />
              <span>Saved Notebook ({bookmarks.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace Body */}
      <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 space-y-6">

        {/* 1. PROTEINS & ALPHAFOLD TAB */}
        {activeTab === 'proteins' && (
          <div className="space-y-6">
            {/* Quick-Try Pill Bar */}
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-[#8C94A8] uppercase tracking-wider block">
                Quick-Try Biological Identifiers (UniProt / Gene Accession)
              </span>
              <div className="flex flex-wrap gap-2">
                {QUICK_TRY_PROTEINS.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setProteinQuery(item.id);
                      handleSearchProtein(item.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      proteinQuery === item.id
                        ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                        : 'bg-[#101625] border-[#1E2840] text-[#8C94A8] hover:text-white hover:border-white/20'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Input */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C94A8]" />
                <input
                  type="text"
                  value={proteinQuery}
                  onChange={(e) => setProteinQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearchProtein()}
                  placeholder="Enter UniProt Accession (e.g., P04637, P00520, P38398)..."
                  className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#0F1523] border border-[#20293F] text-white text-xs font-mono focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>
              <button
                onClick={() => handleSearchProtein()}
                disabled={loading}
                className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all disabled:opacity-50 cursor-pointer shadow-lg shadow-blue-600/20"
              >
                {loading ? 'Querying...' : 'Fetch AlphaFold DB'}
              </button>
            </div>

            {error && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Protein Inspector Card */}
            {proteinData?.prediction && (
              <div className="p-6 rounded-3xl bg-[#0C111E] border border-[#1B2438] space-y-6">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-white/5 pb-5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-400 text-[10px] font-bold uppercase font-mono">
                        {proteinData.prediction.uniprotAccession}
                      </span>
                      <span className="text-[11px] font-semibold text-[#8C94A8]">
                        Taxon {proteinData.prediction.taxId} ({proteinData.prediction.organismScientificName})
                      </span>
                    </div>
                    <h3 className="text-xl font-black text-white">
                      {proteinData.prediction.uniprotDescription}
                    </h3>
                    <p className="text-xs text-blue-300 font-mono">
                      Gene Symbol: {proteinData.prediction.gene || 'N/A'} • Residues {proteinData.prediction.uniprotStart} to {proteinData.prediction.uniprotEnd}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        handleSaveBookmark(
                          'protein',
                          proteinData.prediction!.uniprotDescription,
                          proteinData.prediction!.uniprotAccession,
                          proteinData.prediction!.gene,
                          { cifUrl: proteinData.prediction!.cifUrl }
                        )
                      }
                      className="py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border border-white/10"
                    >
                      <Bookmark className="w-4 h-4" />
                      <span>Bookmark</span>
                    </button>
                    <button
                      onClick={() =>
                        handleConvertToHabit(
                          `Study ${proteinData.prediction!.gene || proteinData.prediction!.uniprotAccession} Structure`,
                          'Proteins'
                        )
                      }
                      className="py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-blue-500/20"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Make Daily Habit</span>
                    </button>
                  </div>
                </div>

                {/* AlphaFold Canonical 4-Tier pLDDT Confidence Breakdown */}
                <div className="space-y-3 bg-[#111728] p-5 rounded-2xl border border-[#202B45]">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-blue-400" />
                      <span>AlphaFold pLDDT Confidence Scale (0-100)</span>
                    </h4>
                    <span className="text-xs font-bold text-blue-400 font-mono">
                      Mean Confidence ~{proteinData.plddtEstimate.averageScore}
                    </span>
                  </div>

                  {/* 4-Band Bar Display */}
                  <div className="h-3 rounded-full bg-black/40 overflow-hidden flex">
                    <div style={{ width: `${proteinData.plddtEstimate.veryHigh}%` }} className="bg-[#0053D6]" title="Very High (>90)" />
                    <div style={{ width: `${proteinData.plddtEstimate.confident}%` }} className="bg-[#65CBF3]" title="Confident (70-90)" />
                    <div style={{ width: `${proteinData.plddtEstimate.low}%` }} className="bg-[#FFDB13]" title="Low (50-70)" />
                    <div style={{ width: `${proteinData.plddtEstimate.veryLow}%` }} className="bg-[#FF7D45]" title="Very Low (<50)" />
                  </div>

                  {/* Legend Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-[#0053D6] shrink-0" />
                      <div>
                        <span className="text-white font-bold block">Very High (&gt;90)</span>
                        <span className="text-[#8C94A8]">{proteinData.plddtEstimate.veryHigh}% of residues</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-[#65CBF3] shrink-0" />
                      <div>
                        <span className="text-white font-bold block">Confident (70-90)</span>
                        <span className="text-[#8C94A8]">{proteinData.plddtEstimate.confident}% of residues</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-[#FFDB13] shrink-0" />
                      <div>
                        <span className="text-white font-bold block">Low (50-70)</span>
                        <span className="text-[#8C94A8]">{proteinData.plddtEstimate.low}% of residues</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-[#FF7D45] shrink-0" />
                      <div>
                        <span className="text-white font-bold block">Very Low (&lt;50)</span>
                        <span className="text-[#8C94A8]">{proteinData.plddtEstimate.veryLow}% (Disordered)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Structure Download & Authoritative Links */}
                <div className="space-y-3">
                  <h4 className="text-xs font-black text-[#8C94A8] uppercase tracking-wider">
                    Authoritative Coordinates & Epistemic Provenance
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <a
                      href={proteinData.prediction.cifUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3.5 rounded-2xl bg-[#111728] border border-[#202B45] hover:border-blue-500/40 flex items-center justify-between text-xs font-semibold text-white transition-all group"
                    >
                      <div>
                        <span className="text-white block font-bold">Download mmCIF</span>
                        <span className="text-[10px] text-[#8C94A8] font-mono">Modern mmCIF Format</span>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#8C94A8] group-hover:text-blue-400" />
                    </a>

                    <a
                      href={proteinData.prediction.pdbUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3.5 rounded-2xl bg-[#111728] border border-[#202B45] hover:border-blue-500/40 flex items-center justify-between text-xs font-semibold text-white transition-all group"
                    >
                      <div>
                        <span className="text-white block font-bold">Download PDB</span>
                        <span className="text-[10px] text-[#8C94A8] font-mono">Legacy PDB Coordinate</span>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#8C94A8] group-hover:text-blue-400" />
                    </a>

                    <a
                      href={`https://alphafold.ebi.ac.uk/entry/${proteinData.prediction.uniprotAccession}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3.5 rounded-2xl bg-blue-600/10 border border-blue-500/30 hover:bg-blue-600/20 flex items-center justify-between text-xs font-semibold text-blue-300 transition-all group"
                    >
                      <div>
                        <span className="text-white block font-bold">AlphaFold DB Portal</span>
                        <span className="text-[10px] text-blue-300 font-mono">Interactive Web Viewer</span>
                      </div>
                      <ExternalLink className="w-4 h-4 text-blue-400" />
                    </a>
                  </div>
                  <p className="text-[11px] text-[#8C94A8] flex items-center gap-1.5 pt-1">
                    <Info className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span>{proteinData.provenance}</span>
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. CHEMISTRY & PUBCHEM TAB */}
        {activeTab === 'chemistry' && (
          <div className="space-y-6">
            {/* Quick-Try Pill Bar */}
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-[#8C94A8] uppercase tracking-wider block">
                Quick-Try Bioactive Small Molecules & Pharmacology
              </span>
              <div className="flex flex-wrap gap-2">
                {QUICK_TRY_COMPOUNDS.map((c) => (
                  <button
                    key={c.name}
                    onClick={() => {
                      setCompoundQuery(c.name);
                      handleSearchCompound(c.name);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      compoundQuery.toLowerCase() === c.name.toLowerCase()
                        ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                        : 'bg-[#101625] border-[#1E2840] text-[#8C94A8] hover:text-white hover:border-white/20'
                    }`}
                  >
                    {c.name} ({c.tag})
                  </button>
                ))}
              </div>
            </div>

            {/* Search Input */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C94A8]" />
                <input
                  type="text"
                  value={compoundQuery}
                  onChange={(e) => setCompoundQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearchCompound()}
                  placeholder="Enter chemical name or CID (e.g., Caffeine, Melatonin, Aspirin, 2244)..."
                  className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#0F1523] border border-[#20293F] text-white text-xs font-mono focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>
              <button
                onClick={() => handleSearchCompound()}
                disabled={loading}
                className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all disabled:opacity-50 cursor-pointer shadow-lg shadow-blue-600/20"
              >
                {loading ? 'Searching...' : 'Search PubChem'}
              </button>
            </div>

            {error && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Compound Details Card */}
            {compoundData && (
              <div className="p-6 rounded-3xl bg-[#0C111E] border border-[#1B2438] space-y-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/5 pb-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold font-mono">
                        PubChem CID {compoundData.cid}
                      </span>
                      {compoundData.lipinskiPassed ? (
                        <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 text-[10px] font-bold">
                          Lipinski Rule-of-5 Compliant
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                          Non-Compliant ({compoundData.lipinskiViolations.length} Violations)
                        </span>
                      )}
                    </div>
                    <h3 className="text-2xl font-black text-white mt-1">
                      {compoundData.name}
                    </h3>
                    <p className="text-xs text-blue-300 font-mono">
                      Formula: {compoundData.molecularFormula} • Weight: {compoundData.molecularWeight.toFixed(2)} g/mol
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        handleSaveBookmark('compound', compoundData.name, `CID:${compoundData.cid}`, compoundData.molecularFormula, {
                          mw: compoundData.molecularWeight,
                          smiles: compoundData.canonicalSmiles,
                        })
                      }
                      className="py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border border-white/10"
                    >
                      <Bookmark className="w-4 h-4" />
                      <span>Bookmark</span>
                    </button>
                    <button
                      onClick={() => handleConvertToHabit(`Log & Research ${compoundData.name}`, 'Pharmacology')}
                      className="py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-blue-500/20"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Turn into Habit</span>
                    </button>
                  </div>
                </div>

                {/* 2D Chemical Diagram + Property Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Structure Image */}
                  <div className="p-4 rounded-2xl bg-[#111728] border border-[#202B45] flex flex-col items-center justify-center text-center">
                    <div className="w-48 h-48 bg-white rounded-xl p-2 flex items-center justify-center shadow-inner overflow-hidden">
                      <img
                        src={compoundData.imageUrl}
                        alt={compoundData.name}
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <span className="text-[10px] text-[#8C94A8] font-mono mt-2">
                      2D SMILES Depiction (PubChem PUG REST)
                    </span>
                  </div>

                  {/* Property Specifications */}
                  <div className="md:col-span-2 space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
                      <div className="p-3 rounded-xl bg-[#111728] border border-[#202B45]">
                        <span className="text-[10px] text-[#8C94A8] uppercase block">LogP (Lipophilicity)</span>
                        <span className="text-white font-bold text-sm">{compoundData.xLogP ?? 'N/A'}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-[#111728] border border-[#202B45]">
                        <span className="text-[10px] text-[#8C94A8] uppercase block">TPSA</span>
                        <span className="text-white font-bold text-sm">{compoundData.tpsa ? `${compoundData.tpsa} Å²` : 'N/A'}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-[#111728] border border-[#202B45]">
                        <span className="text-[10px] text-[#8C94A8] uppercase block">Rotatable Bonds</span>
                        <span className="text-white font-bold text-sm">{compoundData.rotatableBondCount}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-[#111728] border border-[#202B45]">
                        <span className="text-[10px] text-[#8C94A8] uppercase block">H-Bond Donors</span>
                        <span className="text-white font-bold text-sm">{compoundData.hBondDonorCount}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-[#111728] border border-[#202B45]">
                        <span className="text-[10px] text-[#8C94A8] uppercase block">H-Bond Acceptors</span>
                        <span className="text-white font-bold text-sm">{compoundData.hBondAcceptorCount}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-[#111728] border border-[#202B45]">
                        <span className="text-[10px] text-[#8C94A8] uppercase block">Complexity</span>
                        <span className="text-white font-bold text-sm">{compoundData.complexity}</span>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#111728] border border-[#202B45] text-xs">
                      <span className="text-[10px] font-bold text-[#8C94A8] uppercase tracking-wider block mb-1">
                        Canonical SMILES String
                      </span>
                      <p className="font-mono text-blue-300 break-all select-all text-[11px]">
                        {compoundData.canonicalSmiles}
                      </p>
                    </div>

                    {compoundData.lipinskiViolations.length > 0 && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 space-y-1">
                        <span className="font-bold flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Lipinski Violations:
                        </span>
                        <ul className="list-disc list-inside text-[11px] text-amber-200">
                          {compoundData.lipinskiViolations.map((v, i) => (
                            <li key={i}>{v}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-white/5 text-xs text-[#8C94A8]">
                  <span className="flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 text-blue-400" />
                    Curated chemical database: PubChem PUG REST
                  </span>
                  <a
                    href={`https://pubchem.ncbi.nlm.nih.gov/compound/${compoundData.cid}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-400 hover:underline flex items-center gap-1"
                  >
                    <span>View on PubChem</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. BIOMEDICAL LITERATURE TAB */}
        {activeTab === 'literature' && (
          <div className="space-y-6">
            {/* Quick-Try Pill Bar */}
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-[#8C94A8] uppercase tracking-wider block">
                Quick-Try Biomedical Topics & Habit Neuroscience
              </span>
              <div className="flex flex-wrap gap-2">
                {QUICK_TRY_PAPERS.map((p) => (
                  <button
                    key={p.q}
                    onClick={() => {
                      setLiteratureQuery(p.q);
                      handleSearchLiterature(p.q);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      literatureQuery === p.q
                        ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                        : 'bg-[#101625] border-[#1E2840] text-[#8C94A8] hover:text-white hover:border-white/20'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Input */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C94A8]" />
                <input
                  type="text"
                  value={literatureQuery}
                  onChange={(e) => setLiteratureQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearchLiterature()}
                  placeholder="Search 36M+ biomedical citations (e.g. dopamine habit loop, circadian rhythm)..."
                  className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#0F1523] border border-[#20293F] text-white text-xs font-mono focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>
              <button
                onClick={() => handleSearchLiterature()}
                disabled={loading}
                className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all disabled:opacity-50 cursor-pointer shadow-lg shadow-blue-600/20"
              >
                {loading ? 'Searching...' : 'Query Europe PMC'}
              </button>
            </div>

            {error && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Papers List */}
            <div className="space-y-4">
              {literatureResults.map((article) => (
                <div
                  key={article.id}
                  className="p-5 rounded-3xl bg-[#0C111E] border border-[#1B2438] hover:border-blue-500/30 transition-all space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[10px] font-bold font-mono">
                          {article.journalTitle || 'Journal'} ({article.pubYear})
                        </span>
                        {article.isOpenAccess && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-bold">
                            Open Access
                          </span>
                        )}
                        {article.isPreprint && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-bold">
                            Preprint
                          </span>
                        )}
                        <span className="text-[10px] text-[#8C94A8] font-mono">
                          Citations: {article.citedByCount}
                        </span>
                      </div>

                      <h4 className="text-base font-bold text-white leading-snug">
                        {article.title}
                      </h4>
                      <p className="text-xs text-[#8C94A8]">
                        Authors: {article.authorString}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() =>
                          handleSaveBookmark('paper', article.title, article.doi || article.pmid || article.id, article.journalTitle, {
                            url: article.sourceUrl,
                            year: article.pubYear,
                          })
                        }
                        className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white cursor-pointer transition-all border border-white/5"
                        title="Save to Notebook"
                      >
                        <Bookmark className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleConvertToHabit(`Read Article: ${article.title.slice(0, 30)}...`, 'Literature')}
                        className="py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Daily Reading Habit</span>
                      </button>
                    </div>
                  </div>

                  {article.abstractText && (
                    <p className="text-xs text-[#A1ABC0] leading-relaxed line-clamp-3 bg-[#111728] p-3 rounded-xl border border-white/5">
                      {article.abstractText}
                    </p>
                  )}

                  <div className="flex items-center justify-between text-xs text-[#8C94A8] pt-1">
                    <span className="text-[11px]">Source: Europe PMC / PubMed Central</span>
                    <a
                      href={article.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:underline flex items-center gap-1 font-semibold"
                    >
                      <span>Read Publication</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. SAVED NOTEBOOK TAB */}
        {activeTab === 'bookmarks' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-white">Scientific Research Notebook</h3>
                <p className="text-xs text-[#8C94A8]">
                  Persistently stored in your Firebase cloud database under your user account.
                </p>
              </div>
              <span className="text-xs font-mono px-3 py-1 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 font-bold">
                {bookmarks.length} Saved Discoveries
              </span>
            </div>

            {bookmarks.length === 0 ? (
              <div className="p-12 rounded-3xl bg-[#0C111E] border border-[#1B2438] text-center space-y-3">
                <Bookmark className="w-10 h-10 text-[#8C94A8] mx-auto opacity-40" />
                <h4 className="text-base font-bold text-white">Notebook is Empty</h4>
                <p className="text-xs text-[#8C94A8] max-w-sm mx-auto">
                  Bookmark AlphaFold proteins, chemical compounds, or research papers to build your personalized habit research library.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {bookmarks.map((b) => (
                  <div
                    key={b.id}
                    className="p-5 rounded-3xl bg-[#0C111E] border border-[#1B2438] space-y-3 relative group"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400 text-[10px] font-bold uppercase font-mono">
                          {b.category} • {b.identifier}
                        </span>
                        <h4 className="text-base font-bold text-white mt-1 leading-snug">
                          {b.title}
                        </h4>
                        {b.subtitle && (
                          <p className="text-xs text-[#8C94A8]">{b.subtitle}</p>
                        )}
                      </div>
                      <button
                        onClick={() => handleDeleteBookmark(b.id)}
                        className="p-2 rounded-xl text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                        title="Delete bookmark"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs">
                      <span className="text-[10px] text-[#8C94A8]">
                        Saved {new Date(b.createdAt).toLocaleDateString()}
                      </span>
                      <button
                        onClick={() => handleConvertToHabit(`Review ${b.title.slice(0, 24)}`, b.category)}
                        className="text-blue-400 hover:underline flex items-center gap-1 font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Link to Daily Habit</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>

      {/* Guest Auth Gate Modal */}
      <GuestAuthGateModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        featureName="Scientific Research Cloud Sync"
      />
    </div>
  );
}
