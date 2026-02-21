'use client'

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { uploadAndTrainDocument, getDocuments, deleteDocuments } from '@/lib/ragKnowledgeBase'
import { copyToClipboard } from '@/lib/clipboard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
// Tabs available if needed
// import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  FiCopy,
  FiCheck,
  FiThumbsUp,
  FiThumbsDown,
  FiUpload,
  FiFile,
  FiTrash2,
  FiPlus,
  FiEdit2,
  FiSearch,
  FiX,
  FiTarget,
  FiActivity,
  FiTrendingUp,
  FiBarChart2,
  FiUsers,
  FiMessageSquare,
  FiZap,
  FiAlertCircle,
  FiClock,
  FiStar,
  FiLoader,
  FiBookOpen,
  FiMenu,
  FiLayers,
  FiRefreshCw,
  FiArrowRight,
  FiDatabase,
  FiPercent,
  FiHash,
} from 'react-icons/fi'

// ==================== CONSTANTS ====================

const CALL_ASSIST_COORDINATOR_ID = '69997b345dfe8fc2848d4618'
const FEEDBACK_ANALYZER_ID = '69997b46e6cce9ba73b56cf2'
const RAG_ID = '69997b05e12ce168202ff4de'

const AGENTS = [
  { id: CALL_ASSIST_COORDINATOR_ID, name: 'Call Assist Coordinator', purpose: 'Orchestrates objection analysis and response generation' },
  { id: FEEDBACK_ANALYZER_ID, name: 'Feedback Analyzer', purpose: 'Analyzes session feedback and improves templates' },
]

const OBJECTION_COLORS: Record<string, string> = {
  pricing: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  competitor: 'bg-red-500/20 text-red-400 border-red-500/30',
  timing: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  technical: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  trust: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  feature_gap: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
  budget: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  other: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
}

const NAV_ITEMS = [
  { key: 'onboarding', label: 'Onboarding', icon: FiBookOpen },
  { key: 'live-assist', label: 'Live Assist', icon: FiZap },
  { key: 'history', label: 'Session History', icon: FiClock },
  { key: 'analytics', label: 'Analytics', icon: FiBarChart2 },
]

const PERSONA_TEMPLATES = [
  { name: 'Enterprise CTO', industry: 'Technology', role: 'CTO', painPoints: 'Integration complexity, security compliance, scalability concerns', objectionTendencies: 'Technical feasibility, vendor lock-in, ROI justification' },
  { name: 'Startup Founder', industry: 'Startup / SaaS', role: 'Founder / CEO', painPoints: 'Budget constraints, time-to-value, limited resources', objectionTendencies: 'Pricing, timeline, feature completeness' },
  { name: 'VP of Engineering', industry: 'Software', role: 'VP Engineering', painPoints: 'Team adoption, migration risk, developer experience', objectionTendencies: 'Technical debt, learning curve, compatibility' },
]

// ==================== TYPES ====================

interface Persona {
  id: string
  name: string
  industry: string
  role: string
  painPoints: string
  objectionTendencies: string
}

interface ObjectionAnalysis {
  objection_type: string
  confidence_score: number
  intent_signals: string[]
  emotional_tone: string
}

interface RankedSuggestion {
  response_text: string
  relevance_score: number
  objection_type: string
  rationale: string
  feedback?: 'helpful' | 'unhelpful'
  copied?: boolean
}

interface SessionEntry {
  id: string
  timestamp: string
  persona: Persona
  objection: string
  objectionAnalysis: ObjectionAnalysis
  suggestions: RankedSuggestion[]
}

interface WeakPattern {
  objection_type: string
  issue: string
  frequency: string
  impact: string
}

interface ImprovedTemplate {
  objection_type: string
  template_text: string
  improvement_rationale: string
  expected_impact: string
}

interface RankingAdjustment {
  adjustment: string
  reason: string
}

interface FeedbackAnalysis {
  analysis_summary: string
  weak_patterns: WeakPattern[]
  improved_templates: ImprovedTemplate[]
  ranking_adjustments: RankingAdjustment[]
  kb_gap_suggestions: string[]
}

// ==================== HELPERS ====================

function safeParseResult(result: any): any {
  if (!result) return {}
  if (typeof result === 'string') {
    try { return JSON.parse(result) } catch { return { text: result } }
  }
  return result
}

function getObjectionBadgeClass(type: string): string {
  const lower = (type ?? '').toLowerCase().replace(/\s+/g, '_')
  for (const key of Object.keys(OBJECTION_COLORS)) {
    if (lower.includes(key)) return OBJECTION_COLORS[key]
  }
  return OBJECTION_COLORS.other
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9)
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1048576).toFixed(1) + ' MB'
}

function getFileIcon(name: string): string {
  if (name.endsWith('.pdf')) return 'PDF'
  if (name.endsWith('.docx')) return 'DOCX'
  if (name.endsWith('.txt')) return 'TXT'
  return 'FILE'
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

// ==================== LOCALSTORAGE HELPERS ====================

const SESSIONS_KEY = 'salesedge_sessions'
const PERSONAS_KEY = 'salesedge_personas'

function loadSessions(): SessionEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(SESSIONS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

function saveSessions(sessions: SessionEntry[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions))
}

function loadPersonas(): Persona[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(PERSONAS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

function savePersonas(personas: Persona[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem(PERSONAS_KEY, JSON.stringify(personas))
}

// ==================== SAMPLE DATA ====================

const SAMPLE_PERSONAS: Persona[] = [
  { id: 'sp1', name: 'Enterprise CTO', industry: 'Technology', role: 'CTO', painPoints: 'Integration complexity, security compliance', objectionTendencies: 'Technical feasibility, vendor lock-in' },
  { id: 'sp2', name: 'Startup Founder', industry: 'SaaS', role: 'CEO', painPoints: 'Budget constraints, time-to-value', objectionTendencies: 'Pricing, timeline' },
]

const SAMPLE_SESSIONS: SessionEntry[] = [
  {
    id: 'ss1',
    timestamp: new Date(Date.now() - 86400000).toISOString(),
    persona: SAMPLE_PERSONAS[0],
    objection: 'Your solution seems too expensive compared to what we currently use.',
    objectionAnalysis: { objection_type: 'pricing', confidence_score: 92, intent_signals: ['cost comparison', 'existing solution'], emotional_tone: 'skeptical' },
    suggestions: [
      { response_text: 'I understand your concern about cost. Let me walk you through the total cost of ownership, including the operational savings our platform delivers within the first quarter.', relevance_score: 95, objection_type: 'pricing', rationale: 'Addresses cost concern with ROI framing', feedback: 'helpful' },
      { response_text: 'Many of our enterprise clients initially felt the same way. After implementation, they reported a 40% reduction in operational overhead within 6 months.', relevance_score: 88, objection_type: 'pricing', rationale: 'Social proof with quantified outcomes', feedback: 'helpful' },
      { response_text: 'We offer flexible pricing tiers. Could we explore which package aligns best with your current needs and budget?', relevance_score: 82, objection_type: 'pricing', rationale: 'Opens negotiation without discounting', feedback: 'unhelpful' },
    ],
  },
  {
    id: 'ss2',
    timestamp: new Date(Date.now() - 172800000).toISOString(),
    persona: SAMPLE_PERSONAS[1],
    objection: 'We are already evaluating a competitor that seems to have more features.',
    objectionAnalysis: { objection_type: 'competitor', confidence_score: 85, intent_signals: ['feature comparison', 'evaluation process'], emotional_tone: 'neutral' },
    suggestions: [
      { response_text: 'Great that you are doing thorough evaluation. Let me highlight the three areas where our platform uniquely excels and how that translates to faster time-to-market for your team.', relevance_score: 91, objection_type: 'competitor', rationale: 'Redirects to unique strengths', feedback: 'helpful' },
      { response_text: 'Feature count alone does not tell the full story. Our architecture is designed for extensibility so you can build exactly what you need without bloat.', relevance_score: 86, objection_type: 'competitor', rationale: 'Reframes the evaluation criteria' },
    ],
  },
  {
    id: 'ss3',
    timestamp: new Date(Date.now() - 259200000).toISOString(),
    persona: SAMPLE_PERSONAS[0],
    objection: 'We are not sure about the security certifications your product holds.',
    objectionAnalysis: { objection_type: 'trust', confidence_score: 78, intent_signals: ['security concerns', 'compliance requirements'], emotional_tone: 'cautious' },
    suggestions: [
      { response_text: 'Security is our top priority. We hold SOC 2 Type II, ISO 27001, and GDPR certifications. I can share our security whitepaper and connect you with our CISO for any specific questions.', relevance_score: 94, objection_type: 'trust', rationale: 'Direct evidence with expert access', feedback: 'helpful' },
      { response_text: 'We recently completed a third-party penetration test with zero critical findings. Happy to share the summary report under NDA.', relevance_score: 89, objection_type: 'trust', rationale: 'Provides concrete proof point', feedback: 'helpful' },
    ],
  },
]

// ==================== ERROR BOUNDARY ====================

class PageErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ==================== SIDEBAR COMPONENT ====================

function SidebarNav({ activeScreen, onNavigate, sidebarExpanded, onToggleSidebar }: {
  activeScreen: string
  onNavigate: (key: string) => void
  sidebarExpanded: boolean
  onToggleSidebar: () => void
}) {
  return (
    <div className={`fixed left-0 top-0 h-full z-40 flex flex-col border-r border-border bg-card transition-all duration-300 ${sidebarExpanded ? 'w-56' : 'w-16'}`}>
      <div className="flex items-center gap-3 px-4 h-16 border-b border-border">
        <button onClick={onToggleSidebar} className="flex items-center justify-center w-8 h-8 rounded-lg hover:bg-secondary transition-colors">
          <FiMenu className="w-5 h-5 text-emerald-400" />
        </button>
        {sidebarExpanded && (
          <div className="flex flex-col overflow-hidden">
            <span className="text-sm font-bold tracking-tight text-foreground whitespace-nowrap">SalesEdge AI</span>
            <span className="text-[10px] text-muted-foreground whitespace-nowrap">Real-time Call Assist</span>
          </div>
        )}
      </div>
      <nav className="flex-1 flex flex-col gap-1 p-2 mt-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = activeScreen === item.key
          return (
            <button key={item.key} onClick={() => onNavigate(item.key)} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 group ${isActive ? 'bg-emerald-500/15 text-emerald-400' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}>
              <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-emerald-400' : 'text-muted-foreground group-hover:text-foreground'}`} />
              {sidebarExpanded && <span className="text-sm font-medium whitespace-nowrap">{item.label}</span>}
            </button>
          )
        })}
      </nav>
      <div className="p-2 border-t border-border">
        <div className={`flex items-center gap-3 px-3 py-2 ${sidebarExpanded ? '' : 'justify-center'}`}>
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
          {sidebarExpanded && <span className="text-xs text-muted-foreground whitespace-nowrap">System Active</span>}
        </div>
      </div>
    </div>
  )
}

// ==================== SCREEN 1: ONBOARDING ====================

function OnboardingScreen({ personas, setPersonas, sampleMode }: {
  personas: Persona[]
  setPersonas: (p: Persona[]) => void
  sampleMode: boolean
}) {
  const [productDesc, setProductDesc] = useState('')
  const [uploadingFiles, setUploadingFiles] = useState<File[]>([])
  const [uploadStatus, setUploadStatus] = useState<Record<string, 'pending' | 'uploading' | 'success' | 'error'>>({})
  const [uploadMessages, setUploadMessages] = useState<Record<string, string>>({})
  const [kbDocuments, setKbDocuments] = useState<any[]>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [editingPersona, setEditingPersona] = useState<Persona | null>(null)
  const [showPersonaForm, setShowPersonaForm] = useState(false)
  const [personaForm, setPersonaForm] = useState({ name: '', industry: '', role: '', painPoints: '', objectionTendencies: '' })
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetchKBDocs()
  }, [])

  const fetchKBDocs = async () => {
    setKbLoading(true)
    const result = await getDocuments(RAG_ID)
    if (result.success && Array.isArray(result.documents)) {
      setKbDocuments(result.documents)
    }
    setKbLoading(false)
  }

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const files = Array.from(e.dataTransfer.files).filter(f =>
      f.type === 'application/pdf' || f.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || f.type === 'text/plain'
    )
    if (files.length > 0) {
      setUploadingFiles(prev => [...prev, ...files])
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      setUploadingFiles(prev => [...prev, ...files])
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const removeFile = (index: number) => {
    setUploadingFiles(prev => prev.filter((_, i) => i !== index))
  }

  const uploadAllFiles = async () => {
    for (let i = 0; i < uploadingFiles.length; i++) {
      const file = uploadingFiles[i]
      const key = file.name + '_' + i
      setUploadStatus(prev => ({ ...prev, [key]: 'uploading' }))
      const result = await uploadAndTrainDocument(RAG_ID, file)
      if (result.success) {
        setUploadStatus(prev => ({ ...prev, [key]: 'success' }))
        setUploadMessages(prev => ({ ...prev, [key]: 'Uploaded successfully' }))
      } else {
        setUploadStatus(prev => ({ ...prev, [key]: 'error' }))
        setUploadMessages(prev => ({ ...prev, [key]: result.error ?? 'Upload failed' }))
      }
    }
    await fetchKBDocs()
  }

  const handleDeleteDoc = async (fileName: string) => {
    await deleteDocuments(RAG_ID, [fileName])
    await fetchKBDocs()
  }

  const openPersonaForm = (persona?: Persona) => {
    if (persona) {
      setEditingPersona(persona)
      setPersonaForm({ name: persona.name, industry: persona.industry, role: persona.role, painPoints: persona.painPoints, objectionTendencies: persona.objectionTendencies })
    } else {
      setEditingPersona(null)
      setPersonaForm({ name: '', industry: '', role: '', painPoints: '', objectionTendencies: '' })
    }
    setShowPersonaForm(true)
  }

  const savePersona = () => {
    if (!personaForm.name || !personaForm.role) return
    if (editingPersona) {
      const updated = personas.map(p => p.id === editingPersona.id ? { ...editingPersona, ...personaForm } : p)
      setPersonas(updated)
      savePersonas(updated)
    } else {
      const newPersona: Persona = { id: generateId(), ...personaForm }
      const updated = [...personas, newPersona]
      setPersonas(updated)
      savePersonas(updated)
    }
    setShowPersonaForm(false)
  }

  const deletePersona = (id: string) => {
    const updated = personas.filter(p => p.id !== id)
    setPersonas(updated)
    savePersonas(updated)
  }

  const applyTemplate = (template: typeof PERSONA_TEMPLATES[0]) => {
    setPersonaForm({ name: template.name, industry: template.industry, role: template.role, painPoints: template.painPoints, objectionTendencies: template.objectionTendencies })
    setEditingPersona(null)
    setShowPersonaForm(true)
  }

  const displayPersonas = sampleMode && personas.length === 0 ? SAMPLE_PERSONAS : personas
  const kbProgress = kbDocuments.length > 0 ? Math.min(100, kbDocuments.length * 25) : 0

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="space-y-6">
        <Card className="bg-card border-border shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <FiDatabase className="w-5 h-5 text-emerald-400" />
              Knowledge Base Setup
            </CardTitle>
            <CardDescription>Upload product documentation to power intelligent responses</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-sm text-muted-foreground mb-1.5 block">Product Description</Label>
              <Textarea placeholder="Describe your product, its key features, target market, and competitive advantages..." value={sampleMode && !productDesc ? 'SalesEdge AI is an enterprise sales enablement platform that provides real-time response suggestions during prospect calls. Key features include AI-powered objection handling, persona-based response customization, and continuous learning from feedback data.' : productDesc} onChange={(e) => setProductDesc(e.target.value)} className="bg-input border-border min-h-[100px] text-sm" />
            </div>
            <Separator />
            <div>
              <Label className="text-sm text-muted-foreground mb-1.5 block">Upload Documents</Label>
              <div onDrop={handleFileDrop} onDragOver={(e) => { e.preventDefault(); setDragOver(true) }} onDragLeave={() => setDragOver(false)} className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${dragOver ? 'border-emerald-400 bg-emerald-500/5' : 'border-border hover:border-muted-foreground'}`} onClick={() => fileInputRef.current?.click()}>
                <input ref={fileInputRef} type="file" className="hidden" accept=".pdf,.docx,.txt" multiple onChange={handleFileSelect} />
                <FiUpload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Drag and drop files here, or click to browse</p>
                <p className="text-xs text-muted-foreground mt-1">Supports PDF, DOCX, TXT</p>
              </div>
            </div>
            {uploadingFiles.length > 0 && (
              <div className="space-y-2">
                {uploadingFiles.map((file, i) => {
                  const key = file.name + '_' + i
                  const status = uploadStatus[key]
                  return (
                    <div key={key} className="flex items-center gap-3 p-2 rounded-lg bg-secondary/50">
                      <div className="flex items-center justify-center w-8 h-8 rounded bg-muted text-xs font-mono font-bold text-emerald-400">{getFileIcon(file.name)}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm truncate">{file.name}</p>
                        <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                      </div>
                      {status === 'uploading' && <FiLoader className="w-4 h-4 animate-spin text-emerald-400" />}
                      {status === 'success' && <FiCheck className="w-4 h-4 text-emerald-400" />}
                      {status === 'error' && <FiAlertCircle className="w-4 h-4 text-red-400" />}
                      {!status && <button onClick={(e) => { e.stopPropagation(); removeFile(i) }} className="text-muted-foreground hover:text-red-400 transition-colors"><FiX className="w-4 h-4" /></button>}
                    </div>
                  )
                })}
                <Button onClick={uploadAllFiles} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white">
                  <FiUpload className="w-4 h-4 mr-2" /> Save and Build KB
                </Button>
              </div>
            )}
            <Separator />
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label className="text-sm text-muted-foreground">KB Completion</Label>
                <span className="text-xs text-emerald-400">{sampleMode ? 75 : kbProgress}%</span>
              </div>
              <Progress value={sampleMode ? 75 : kbProgress} className="h-2" />
            </div>
            {kbLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : kbDocuments.length > 0 ? (
              <div className="space-y-2">
                <Label className="text-sm text-muted-foreground">Uploaded Documents</Label>
                {kbDocuments.map((doc, i) => (
                  <div key={i} className="flex items-center gap-3 p-2 rounded-lg bg-secondary/50">
                    <FiFile className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    <span className="text-sm flex-1 truncate">{doc?.fileName ?? 'Unknown'}</span>
                    <Badge variant="outline" className="text-xs">{doc?.status ?? 'unknown'}</Badge>
                    <button onClick={() => handleDeleteDoc(doc?.fileName)} className="text-muted-foreground hover:text-red-400 transition-colors"><FiTrash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground text-center py-2">No documents uploaded yet</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card className="bg-card border-border shadow-md">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <FiUsers className="w-5 h-5 text-emerald-400" />
                  Persona Builder
                </CardTitle>
                <CardDescription>Define target personas for personalized responses</CardDescription>
              </div>
              <Button onClick={() => openPersonaForm()} size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <FiPlus className="w-4 h-4 mr-1" /> Add
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-2 block">Quick Templates</Label>
              <div className="flex flex-wrap gap-2">
                {PERSONA_TEMPLATES.map((t, i) => (
                  <button key={i} onClick={() => applyTemplate(t)} className="text-xs px-3 py-1.5 rounded-full border border-border bg-secondary hover:bg-emerald-500/10 hover:border-emerald-500/30 transition-colors text-muted-foreground hover:text-emerald-400">{t.name}</button>
                ))}
              </div>
            </div>
            <Separator />
            {displayPersonas.length === 0 ? (
              <div className="text-center py-8">
                <FiUsers className="w-10 h-10 mx-auto mb-3 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">No personas defined yet</p>
                <p className="text-xs text-muted-foreground mt-1">Use a template above or click Add to create one</p>
              </div>
            ) : (
              <ScrollArea className="max-h-[400px]">
                <div className="space-y-3 pr-2">
                  {displayPersonas.map((persona) => (
                    <Card key={persona.id} className="bg-secondary/50 border-border">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <p className="font-semibold text-sm">{persona.name}</p>
                            <p className="text-xs text-muted-foreground">{persona.role} - {persona.industry}</p>
                          </div>
                          <div className="flex gap-1">
                            <button onClick={() => openPersonaForm(persona)} className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"><FiEdit2 className="w-3.5 h-3.5" /></button>
                            <button onClick={() => deletePersona(persona.id)} className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-red-400"><FiTrash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Pain Points</span>
                            <p className="text-xs text-foreground/80">{persona.painPoints}</p>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Objection Tendencies</span>
                            <p className="text-xs text-foreground/80">{persona.objectionTendencies}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        <Dialog open={showPersonaForm} onOpenChange={setShowPersonaForm}>
          <DialogContent className="bg-card border-border">
            <DialogHeader>
              <DialogTitle>{editingPersona ? 'Edit Persona' : 'Create Persona'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 mt-2">
              <div>
                <Label className="text-xs text-muted-foreground">Name *</Label>
                <Input value={personaForm.name} onChange={(e) => setPersonaForm(prev => ({ ...prev, name: e.target.value }))} placeholder="e.g., Enterprise CTO" className="bg-input border-border mt-1" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs text-muted-foreground">Industry</Label>
                  <Input value={personaForm.industry} onChange={(e) => setPersonaForm(prev => ({ ...prev, industry: e.target.value }))} placeholder="e.g., Technology" className="bg-input border-border mt-1" />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Role *</Label>
                  <Input value={personaForm.role} onChange={(e) => setPersonaForm(prev => ({ ...prev, role: e.target.value }))} placeholder="e.g., CTO" className="bg-input border-border mt-1" />
                </div>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Pain Points</Label>
                <Textarea value={personaForm.painPoints} onChange={(e) => setPersonaForm(prev => ({ ...prev, painPoints: e.target.value }))} placeholder="Comma-separated pain points..." className="bg-input border-border mt-1 min-h-[60px]" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Objection Tendencies</Label>
                <Textarea value={personaForm.objectionTendencies} onChange={(e) => setPersonaForm(prev => ({ ...prev, objectionTendencies: e.target.value }))} placeholder="Common objection types..." className="bg-input border-border mt-1 min-h-[60px]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setShowPersonaForm(false)}>Cancel</Button>
                <Button onClick={savePersona} disabled={!personaForm.name || !personaForm.role} className="bg-emerald-600 hover:bg-emerald-700 text-white">Save Persona</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}

// ==================== SCREEN 2: LIVE ASSIST ====================

function LiveAssistScreen({ personas, sessions, setSessions, activeAgentId, setActiveAgentId, sampleMode, onNavigate }: {
  personas: Persona[]
  sessions: SessionEntry[]
  setSessions: (s: SessionEntry[]) => void
  activeAgentId: string | null
  setActiveAgentId: (id: string | null) => void
  sampleMode: boolean
  onNavigate: (key: string) => void
}) {
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>('')
  const [objectionInput, setObjectionInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentAnalysis, setCurrentAnalysis] = useState<ObjectionAnalysis | null>(null)
  const [currentSuggestions, setCurrentSuggestions] = useState<RankedSuggestion[]>([])
  const [personaMatchQuality, setPersonaMatchQuality] = useState<string>('')
  const [processingNotes, setProcessingNotes] = useState<string>('')
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const [feedbackSaved, setFeedbackSaved] = useState<number | null>(null)

  const displayPersonas = sampleMode && personas.length === 0 ? SAMPLE_PERSONAS : personas

  useEffect(() => {
    if (sampleMode && currentSuggestions.length === 0 && SAMPLE_SESSIONS.length > 0) {
      const sample = SAMPLE_SESSIONS[0]
      setCurrentAnalysis(sample.objectionAnalysis)
      setCurrentSuggestions(sample.suggestions)
      setObjectionInput(sample.objection)
      setPersonaMatchQuality('Good')
      setProcessingNotes('Sample data - objection classified as pricing with high confidence')
    }
  }, [sampleMode, currentSuggestions.length])

  const handleSubmit = useCallback(async () => {
    if (!objectionInput.trim()) return
    const persona = displayPersonas.find(p => p.id === selectedPersonaId) || displayPersonas[0]
    if (!persona) {
      setError('Please create a persona in the Onboarding screen first.')
      return
    }

    setLoading(true)
    setError(null)
    setCurrentAnalysis(null)
    setCurrentSuggestions([])
    setPersonaMatchQuality('')
    setProcessingNotes('')
    setActiveAgentId(CALL_ASSIST_COORDINATOR_ID)

    const message = `Prospect objection: "${objectionInput}"\n\nTarget Persona:\n- Industry: ${persona.industry}\n- Role: ${persona.role}\n- Pain Points: ${persona.painPoints}\n- Objection Tendencies: ${persona.objectionTendencies}`

    const result = await callAIAgent(message, CALL_ASSIST_COORDINATOR_ID)
    setActiveAgentId(null)

    if (result.success) {
      const data = safeParseResult(result?.response?.result)
      const analysis: ObjectionAnalysis = {
        objection_type: data?.objection_analysis?.objection_type ?? 'unknown',
        confidence_score: data?.objection_analysis?.confidence_score ?? 0,
        intent_signals: Array.isArray(data?.objection_analysis?.intent_signals) ? data.objection_analysis.intent_signals : [],
        emotional_tone: data?.objection_analysis?.emotional_tone ?? 'neutral',
      }
      const suggestions: RankedSuggestion[] = Array.isArray(data?.ranked_suggestions) ? data.ranked_suggestions.map((s: any) => ({
        response_text: s?.response_text ?? '',
        relevance_score: s?.relevance_score ?? 0,
        objection_type: s?.objection_type ?? '',
        rationale: s?.rationale ?? '',
      })) : []

      setCurrentAnalysis(analysis)
      setCurrentSuggestions(suggestions)
      setPersonaMatchQuality(data?.persona_match_quality ?? '')
      setProcessingNotes(data?.processing_notes ?? '')

      if (suggestions.length > 0) {
        const sessionEntry: SessionEntry = {
          id: generateId(),
          timestamp: new Date().toISOString(),
          persona,
          objection: objectionInput,
          objectionAnalysis: analysis,
          suggestions,
        }
        const updated = [sessionEntry, ...sessions]
        setSessions(updated)
        saveSessions(updated)
      }
    } else {
      setError(result.error ?? 'Unable to generate responses. Please check your KB setup.')
    }
    setLoading(false)
  }, [objectionInput, selectedPersonaId, displayPersonas, sessions, setSessions, setActiveAgentId])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      handleSubmit()
    }
  }

  const handleCopy = async (text: string, index: number) => {
    await copyToClipboard(text)
    setCopiedIndex(index)
    setTimeout(() => setCopiedIndex(null), 2000)
  }

  const handleFeedback = (index: number, type: 'helpful' | 'unhelpful') => {
    const updated = currentSuggestions.map((s, i) => i === index ? { ...s, feedback: type } : s)
    setCurrentSuggestions(updated)
    setFeedbackSaved(index)
    setTimeout(() => setFeedbackSaved(null), 1500)

    const latestSession = sessions[0]
    if (latestSession) {
      const updatedSessions = sessions.map((sess, i) =>
        i === 0 ? { ...sess, suggestions: updated } : sess
      )
      setSessions(updatedSessions)
      saveSessions(updatedSessions)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Card className="bg-card border-border shadow-md">
        <CardContent className="p-4 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <Label className="text-xs text-muted-foreground mb-1 block">Target Persona</Label>
              <Select value={selectedPersonaId} onValueChange={setSelectedPersonaId}>
                <SelectTrigger className="bg-input border-border">
                  <SelectValue placeholder="Select a persona..." />
                </SelectTrigger>
                <SelectContent className="bg-popover border-border">
                  {displayPersonas.map(p => (
                    <SelectItem key={p.id} value={p.id}>{p.name} - {p.role}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Prospect Objection</Label>
            <Textarea value={objectionInput} onChange={(e) => setObjectionInput(e.target.value)} onKeyDown={handleKeyDown} placeholder="Paste or type the prospect's question/objection..." className="bg-input border-border min-h-[80px] text-sm" />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-muted-foreground">Press Cmd+Enter to submit</span>
            <Button onClick={handleSubmit} disabled={loading || !objectionInput.trim()} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              {loading ? <><FiLoader className="w-4 h-4 mr-2 animate-spin" /> Processing...</> : <><FiZap className="w-4 h-4 mr-2" /> Get Responses</>}
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && (
        <Card className="bg-red-500/10 border-red-500/30">
          <CardContent className="p-4 flex items-start gap-3">
            <FiAlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm text-red-400">{error}</p>
              <button onClick={() => onNavigate('onboarding')} className="text-xs text-red-400/70 hover:text-red-400 mt-1 underline">Go to Onboarding to configure KB</button>
            </div>
          </CardContent>
        </Card>
      )}

      {loading && (
        <div className="space-y-4">
          <Card className="bg-card border-border shadow-md">
            <CardContent className="p-4 space-y-3">
              <Skeleton className="h-4 w-1/3" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-20" />
                <Skeleton className="h-6 w-16" />
                <Skeleton className="h-6 w-24" />
              </div>
              <Skeleton className="h-3 w-2/3" />
            </CardContent>
          </Card>
          {[1, 2, 3].map(idx => (
            <Card key={idx} className="bg-card border-border shadow-md">
              <CardContent className="p-4 space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-3/4" />
                <div className="flex items-center gap-3 pt-2">
                  <Skeleton className="h-2 w-24" />
                  <Skeleton className="h-6 w-16" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!loading && currentAnalysis && (
        <Card className="bg-card border-border shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <FiTarget className="w-4 h-4 text-emerald-400" />
              Objection Analysis
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={`${getObjectionBadgeClass(currentAnalysis.objection_type)} border text-xs`}>{currentAnalysis.objection_type}</Badge>
              <Badge variant="outline" className="text-xs">Confidence: {currentAnalysis.confidence_score}%</Badge>
              <Badge variant="outline" className="text-xs">Tone: {currentAnalysis.emotional_tone}</Badge>
            </div>
            {currentAnalysis.intent_signals.length > 0 && (
              <div>
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Intent Signals</span>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {currentAnalysis.intent_signals.map((signal, i) => (
                    <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">{signal}</span>
                  ))}
                </div>
              </div>
            )}
            {personaMatchQuality && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Persona Match</span>
                <span className="text-xs text-emerald-400">{personaMatchQuality}</span>
              </div>
            )}
            {processingNotes && (
              <p className="text-xs text-muted-foreground">{processingNotes}</p>
            )}
          </CardContent>
        </Card>
      )}

      {!loading && currentSuggestions.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <FiMessageSquare className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold">Response Suggestions</h3>
            <span className="text-xs text-muted-foreground">({currentSuggestions.length})</span>
          </div>
          {currentSuggestions.map((suggestion, i) => (
            <Card key={i} className={`bg-card border-border shadow-md transition-all duration-200 ${i === 0 ? 'border-l-2 border-l-emerald-500' : ''}`}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <p className="text-sm leading-relaxed flex-1">{suggestion.response_text}</p>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button onClick={() => handleCopy(suggestion.response_text, i)} className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground">
                      {copiedIndex === i ? <FiCheck className="w-4 h-4 text-emerald-400" /> : <FiCopy className="w-4 h-4" />}
                    </button>
                    <button onClick={() => handleFeedback(i, 'helpful')} className={`p-1.5 rounded transition-colors ${suggestion.feedback === 'helpful' ? 'text-emerald-400 bg-emerald-500/10' : 'text-muted-foreground hover:text-emerald-400 hover:bg-secondary'}`}>
                      <FiThumbsUp className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleFeedback(i, 'unhelpful')} className={`p-1.5 rounded transition-colors ${suggestion.feedback === 'unhelpful' ? 'text-red-400 bg-red-500/10' : 'text-muted-foreground hover:text-red-400 hover:bg-secondary'}`}>
                      <FiThumbsDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <Badge className={`${getObjectionBadgeClass(suggestion.objection_type)} border text-[10px]`}>{suggestion.objection_type}</Badge>
                  <div className="flex items-center gap-2 flex-1 min-w-[100px]">
                    <span className="text-[10px] text-muted-foreground">Relevance</span>
                    <div className="flex-1 max-w-[120px]">
                      <Progress value={suggestion.relevance_score} className="h-1.5" />
                    </div>
                    <span className="text-[10px] text-emerald-400 font-medium">{suggestion.relevance_score}%</span>
                  </div>
                  {copiedIndex === i && <span className="text-xs text-emerald-400">Copied!</span>}
                  {feedbackSaved === i && <span className="text-xs text-muted-foreground">Feedback saved</span>}
                </div>
                {suggestion.rationale && (
                  <p className="text-xs text-muted-foreground mt-2 italic">{suggestion.rationale}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!loading && !currentAnalysis && !error && !sampleMode && (
        <div className="text-center py-12">
          <FiMessageSquare className="w-12 h-12 mx-auto mb-4 text-muted-foreground/30" />
          <p className="text-sm text-muted-foreground">Enter a prospect objection above to get AI-powered response suggestions</p>
          <p className="text-xs text-muted-foreground mt-2">Responses are personalized based on your selected persona and knowledge base</p>
        </div>
      )}
    </div>
  )
}

// ==================== SCREEN 3: SESSION HISTORY ====================

function SessionHistoryScreen({ sessions, setSessions, activeAgentId, setActiveAgentId, sampleMode }: {
  sessions: SessionEntry[]
  setSessions: (s: SessionEntry[]) => void
  activeAgentId: string | null
  setActiveAgentId: (id: string | null) => void
  sampleMode: boolean
}) {
  const [selectedSession, setSelectedSession] = useState<SessionEntry | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterRating, setFilterRating] = useState<string>('all')
  const [optimizing, setOptimizing] = useState(false)
  const [optimizationResult, setOptimizationResult] = useState<FeedbackAnalysis | null>(null)
  const [optimizeError, setOptimizeError] = useState<string | null>(null)
  const [templateCopied, setTemplateCopied] = useState<number | null>(null)

  const displaySessions = sampleMode && sessions.length === 0 ? SAMPLE_SESSIONS : sessions

  const filteredSessions = useMemo(() => {
    return displaySessions.filter(s => {
      const matchesSearch = !searchQuery || s.objection.toLowerCase().includes(searchQuery.toLowerCase()) || s.persona.name.toLowerCase().includes(searchQuery.toLowerCase())
      if (filterRating === 'low') {
        const helpfulCount = s.suggestions.filter(sg => sg.feedback === 'helpful').length
        const totalFeedback = s.suggestions.filter(sg => sg.feedback).length
        return matchesSearch && totalFeedback > 0 && helpfulCount / totalFeedback < 0.5
      }
      return matchesSearch
    })
  }, [displaySessions, searchQuery, filterRating])

  const getSessionRating = useCallback((session: SessionEntry) => {
    const withFeedback = session.suggestions.filter(s => s.feedback)
    if (withFeedback.length === 0) return null
    const helpful = withFeedback.filter(s => s.feedback === 'helpful').length
    return Math.round((helpful / withFeedback.length) * 100)
  }, [])

  const handleOptimize = async () => {
    setOptimizing(true)
    setOptimizeError(null)
    setOptimizationResult(null)
    setActiveAgentId(FEEDBACK_ANALYZER_ID)

    const feedbackData = displaySessions.map(s => ({
      objection: s.objection,
      type: s.objectionAnalysis?.objection_type,
      suggestions: s.suggestions.map(sg => ({
        text: sg.response_text,
        score: sg.relevance_score,
        feedback: sg.feedback,
      })),
    }))

    const message = `Analyze this accumulated session feedback and identify weak patterns:\n\n${JSON.stringify(feedbackData, null, 2)}`
    const result = await callAIAgent(message, FEEDBACK_ANALYZER_ID)
    setActiveAgentId(null)

    if (result.success) {
      const data = safeParseResult(result?.response?.result)
      setOptimizationResult({
        analysis_summary: data?.analysis_summary ?? '',
        weak_patterns: Array.isArray(data?.weak_patterns) ? data.weak_patterns : [],
        improved_templates: Array.isArray(data?.improved_templates) ? data.improved_templates : [],
        ranking_adjustments: Array.isArray(data?.ranking_adjustments) ? data.ranking_adjustments : [],
        kb_gap_suggestions: Array.isArray(data?.kb_gap_suggestions) ? data.kb_gap_suggestions : [],
      })
    } else {
      setOptimizeError(result.error ?? 'Failed to analyze feedback')
    }
    setOptimizing(false)
  }

  const handleCopyTemplate = async (text: string, index: number) => {
    await copyToClipboard(text)
    setTemplateCopied(index)
    setTimeout(() => setTemplateCopied(null), 2000)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div className="lg:col-span-2 space-y-4">
        <div className="flex items-center gap-2">
          <div className="flex-1 relative">
            <FiSearch className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search sessions..." className="bg-input border-border pl-9 text-sm" />
          </div>
          <Select value={filterRating} onValueChange={setFilterRating}>
            <SelectTrigger className="bg-input border-border w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-popover border-border">
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="low">Low Rated</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <ScrollArea className="h-[calc(100vh-280px)]">
          <div className="space-y-2 pr-2">
            {filteredSessions.length === 0 ? (
              <div className="text-center py-8">
                <FiClock className="w-10 h-10 mx-auto mb-3 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">No sessions found</p>
              </div>
            ) : (
              filteredSessions.map((session) => {
                const rating = getSessionRating(session)
                const isSelected = selectedSession?.id === session.id
                return (
                  <Card key={session.id} onClick={() => setSelectedSession(session)} className={`bg-card border-border cursor-pointer transition-all duration-200 hover:border-emerald-500/30 ${isSelected ? 'border-emerald-500/50 bg-emerald-500/5' : ''}`}>
                    <CardContent className="p-3">
                      <div className="flex items-start justify-between mb-1.5">
                        <p className="text-xs text-muted-foreground">{new Date(session.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                        {rating !== null && (
                          <Badge variant="outline" className={`text-[10px] ${rating >= 70 ? 'text-emerald-400 border-emerald-500/30' : rating >= 50 ? 'text-amber-400 border-amber-500/30' : 'text-red-400 border-red-500/30'}`}>
                            {rating}% helpful
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm truncate mb-1.5">{session.objection}</p>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px]">{session.persona.name}</Badge>
                        <Badge className={`${getObjectionBadgeClass(session.objectionAnalysis?.objection_type ?? '')} border text-[10px]`}>{session.objectionAnalysis?.objection_type ?? 'unknown'}</Badge>
                        <span className="text-[10px] text-muted-foreground ml-auto">{session.suggestions.length} responses</span>
                      </div>
                    </CardContent>
                  </Card>
                )
              })
            )}
          </div>
        </ScrollArea>

        <Button onClick={handleOptimize} disabled={optimizing || displaySessions.length === 0} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white">
          {optimizing ? <><FiLoader className="w-4 h-4 mr-2 animate-spin" /> Analyzing...</> : <><FiRefreshCw className="w-4 h-4 mr-2" /> Optimize Suggestions</>}
        </Button>
      </div>

      <div className="lg:col-span-3">
        <ScrollArea className="h-[calc(100vh-200px)]">
          {optimizing && (
            <div className="space-y-4 pr-2">
              <Card className="bg-card border-border shadow-md">
                <CardContent className="p-4 space-y-3">
                  <Skeleton className="h-5 w-1/3" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-4 w-2/3" />
                </CardContent>
              </Card>
              <Card className="bg-card border-border shadow-md">
                <CardContent className="p-4 space-y-3">
                  <Skeleton className="h-5 w-1/4" />
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </CardContent>
              </Card>
            </div>
          )}

          {!optimizing && optimizationResult ? (
            <div className="space-y-4 pr-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-2"><FiActivity className="w-4 h-4 text-emerald-400" /> Optimization Results</h3>
                <button onClick={() => setOptimizationResult(null)} className="text-xs text-muted-foreground hover:text-foreground transition-colors">Back to detail</button>
              </div>

              {optimizationResult.analysis_summary && (
                <Card className="bg-card border-border shadow-md">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Analysis Summary</CardTitle>
                  </CardHeader>
                  <CardContent>{renderMarkdown(optimizationResult.analysis_summary)}</CardContent>
                </Card>
              )}

              {optimizationResult.weak_patterns.length > 0 && (
                <Card className="bg-card border-border shadow-md">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2"><FiAlertCircle className="w-4 h-4 text-amber-400" /> Weak Patterns</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {optimizationResult.weak_patterns.map((wp, i) => (
                      <div key={i} className="p-3 rounded-lg bg-secondary/50 space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge className={`${getObjectionBadgeClass(wp.objection_type)} border text-[10px]`}>{wp.objection_type}</Badge>
                          <Badge variant="outline" className="text-[10px]">Freq: {wp.frequency}</Badge>
                        </div>
                        <p className="text-sm">{wp.issue}</p>
                        <p className="text-xs text-muted-foreground">Impact: {wp.impact}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {optimizationResult.improved_templates.length > 0 && (
                <Card className="bg-card border-border shadow-md">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2"><FiStar className="w-4 h-4 text-emerald-400" /> Improved Templates</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {optimizationResult.improved_templates.map((tmpl, i) => (
                      <div key={i} className="p-3 rounded-lg bg-secondary/50 space-y-2">
                        <div className="flex items-center justify-between">
                          <Badge className={`${getObjectionBadgeClass(tmpl.objection_type)} border text-[10px]`}>{tmpl.objection_type}</Badge>
                          <button onClick={() => handleCopyTemplate(tmpl.template_text, i)} className="p-1 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
                            {templateCopied === i ? <FiCheck className="w-3.5 h-3.5 text-emerald-400" /> : <FiCopy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        <p className="text-sm">{tmpl.template_text}</p>
                        <p className="text-xs text-muted-foreground italic">{tmpl.improvement_rationale}</p>
                        <p className="text-xs text-emerald-400">Expected impact: {tmpl.expected_impact}</p>
                        {templateCopied === i && <span className="text-xs text-emerald-400">Copied!</span>}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {optimizationResult.ranking_adjustments.length > 0 && (
                <Card className="bg-card border-border shadow-md">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2"><FiLayers className="w-4 h-4 text-blue-400" /> Ranking Adjustments</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {optimizationResult.ranking_adjustments.map((adj, i) => (
                      <div key={i} className="p-3 rounded-lg bg-secondary/50 space-y-1">
                        <p className="text-sm font-medium">{adj.adjustment}</p>
                        <p className="text-xs text-muted-foreground">{adj.reason}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {optimizationResult.kb_gap_suggestions.length > 0 && (
                <Card className="bg-card border-border shadow-md">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2"><FiDatabase className="w-4 h-4 text-purple-400" /> KB Gap Suggestions</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-1.5">
                      {optimizationResult.kb_gap_suggestions.map((gap, i) => (
                        <li key={i} className="text-sm flex items-start gap-2">
                          <FiArrowRight className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                          <span>{gap}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </div>
          ) : !optimizing && selectedSession ? (
            <div className="space-y-4 pr-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Session Detail</h3>
                <span className="text-xs text-muted-foreground">{new Date(selectedSession.timestamp).toLocaleString()}</span>
              </div>

              <Card className="bg-card border-border shadow-md">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Badge variant="outline" className="text-xs">{selectedSession.persona.name}</Badge>
                    <Badge variant="outline" className="text-xs">{selectedSession.persona.role}</Badge>
                  </div>
                  <p className="text-sm font-medium mb-3">{'"'}{selectedSession.objection}{'"'}</p>
                  <div className="flex flex-wrap gap-2">
                    <Badge className={`${getObjectionBadgeClass(selectedSession.objectionAnalysis?.objection_type ?? '')} border text-[10px]`}>{selectedSession.objectionAnalysis?.objection_type ?? 'unknown'}</Badge>
                    <Badge variant="outline" className="text-[10px]">Confidence: {selectedSession.objectionAnalysis?.confidence_score ?? 0}%</Badge>
                    <Badge variant="outline" className="text-[10px]">Tone: {selectedSession.objectionAnalysis?.emotional_tone ?? 'N/A'}</Badge>
                  </div>
                  {Array.isArray(selectedSession.objectionAnalysis?.intent_signals) && selectedSession.objectionAnalysis.intent_signals.length > 0 && (
                    <div className="mt-3">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Intent Signals</span>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {selectedSession.objectionAnalysis.intent_signals.map((signal, i) => (
                          <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">{signal}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Responses Given</h4>
                {selectedSession.suggestions.map((s, i) => (
                  <Card key={i} className="bg-card border-border shadow-sm">
                    <CardContent className="p-3">
                      <p className="text-sm mb-2">{s.response_text}</p>
                      <div className="flex items-center gap-3 flex-wrap">
                        <Badge className={`${getObjectionBadgeClass(s.objection_type)} border text-[10px]`}>{s.objection_type}</Badge>
                        <span className="text-[10px] text-muted-foreground">Score: {s.relevance_score}%</span>
                        {s.feedback === 'helpful' && (
                          <span className="flex items-center gap-1 text-xs text-emerald-400"><FiThumbsUp className="w-3 h-3" /> Helpful</span>
                        )}
                        {s.feedback === 'unhelpful' && (
                          <span className="flex items-center gap-1 text-xs text-red-400"><FiThumbsDown className="w-3 h-3" /> Unhelpful</span>
                        )}
                        {!s.feedback && <span className="text-[10px] text-muted-foreground">No feedback</span>}
                      </div>
                      {s.rationale && (
                        <p className="text-xs text-muted-foreground mt-1.5 italic">{s.rationale}</p>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ) : !optimizing ? (
            <div className="flex flex-col items-center justify-center h-full min-h-[300px]">
              <FiClock className="w-12 h-12 mb-4 text-muted-foreground/20" />
              <p className="text-sm text-muted-foreground">Select a session to view details</p>
              <p className="text-xs text-muted-foreground mt-1">Or click Optimize Suggestions to analyze all feedback</p>
            </div>
          ) : null}
        </ScrollArea>

        {optimizeError && (
          <div className="mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center gap-2">
            <FiAlertCircle className="w-4 h-4 text-red-400" />
            <p className="text-sm text-red-400">{optimizeError}</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ==================== SCREEN 4: ANALYTICS ====================

function AnalyticsScreen({ sessions, sampleMode }: {
  sessions: SessionEntry[]
  sampleMode: boolean
}) {
  const displaySessions = sampleMode && sessions.length === 0 ? SAMPLE_SESSIONS : sessions

  const analytics = useMemo(() => {
    if (displaySessions.length === 0) return null

    const allSuggestions = displaySessions.flatMap(s => s.suggestions)
    const withFeedback = allSuggestions.filter(s => s.feedback)
    const helpfulCount = withFeedback.filter(s => s.feedback === 'helpful').length
    const helpfulRate = withFeedback.length > 0 ? Math.round((helpfulCount / withFeedback.length) * 100) : 0

    const typeCounts: Record<string, { total: number; helpful: number; unhelpful: number }> = {}
    for (const session of displaySessions) {
      const type = session.objectionAnalysis?.objection_type ?? 'unknown'
      if (!typeCounts[type]) typeCounts[type] = { total: 0, helpful: 0, unhelpful: 0 }
      typeCounts[type].total++
      for (const s of session.suggestions) {
        if (s.feedback === 'helpful') typeCounts[type].helpful++
        if (s.feedback === 'unhelpful') typeCounts[type].unhelpful++
      }
    }

    const mostCommon = Object.entries(typeCounts).sort((a, b) => b[1].total - a[1].total)[0]
    const mostCommonType = mostCommon ? mostCommon[0] : 'N/A'

    const midPoint = Math.floor(displaySessions.length / 2)
    const recentSessions = displaySessions.slice(0, Math.max(midPoint, 1))
    const olderSessions = displaySessions.slice(Math.max(midPoint, 1))

    const recentHelpful = recentSessions.flatMap(s => s.suggestions).filter(s => s.feedback === 'helpful').length
    const recentTotal = recentSessions.flatMap(s => s.suggestions).filter(s => s.feedback).length
    const olderHelpful = olderSessions.flatMap(s => s.suggestions).filter(s => s.feedback === 'helpful').length
    const olderTotal = olderSessions.flatMap(s => s.suggestions).filter(s => s.feedback).length
    const recentRate = recentTotal > 0 ? Math.round((recentHelpful / recentTotal) * 100) : 0
    const olderRate = olderTotal > 0 ? Math.round((olderHelpful / olderTotal) * 100) : 0
    const trend = recentRate - olderRate

    const weeklyData: { week: string; rate: number; count: number }[] = []
    const sortedByTime = [...displaySessions].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    const weekMap: Record<string, { helpful: number; total: number; count: number }> = {}

    for (const s of sortedByTime) {
      const d = new Date(s.timestamp)
      const weekStart = new Date(d)
      weekStart.setDate(d.getDate() - d.getDay())
      const weekKey = weekStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
      if (!weekMap[weekKey]) weekMap[weekKey] = { helpful: 0, total: 0, count: 0 }
      weekMap[weekKey].count++
      for (const sg of s.suggestions) {
        if (sg.feedback) {
          weekMap[weekKey].total++
          if (sg.feedback === 'helpful') weekMap[weekKey].helpful++
        }
      }
    }
    for (const [week, data] of Object.entries(weekMap)) {
      weeklyData.push({
        week,
        rate: data.total > 0 ? Math.round((data.helpful / data.total) * 100) : 0,
        count: data.count,
      })
    }

    return { helpfulRate, totalSessions: displaySessions.length, mostCommonType, trend, typeCounts, weeklyData }
  }, [displaySessions])

  if (!analytics) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <FiBarChart2 className="w-12 h-12 mb-4 text-muted-foreground/20" />
        <p className="text-sm text-muted-foreground">No session data available yet</p>
        <p className="text-xs text-muted-foreground mt-1">Complete some sessions in Live Assist to see analytics</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card border-border shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">Helpfulness Rate</span>
              <FiPercent className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-bold">{analytics.helpfulRate}%</p>
            <Progress value={analytics.helpfulRate} className="h-1.5 mt-2" />
          </CardContent>
        </Card>
        <Card className="bg-card border-border shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">Total Sessions</span>
              <FiHash className="w-4 h-4 text-blue-400" />
            </div>
            <p className="text-2xl font-bold">{analytics.totalSessions}</p>
            <p className="text-xs text-muted-foreground mt-2">Across all personas</p>
          </CardContent>
        </Card>
        <Card className="bg-card border-border shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">Top Objection</span>
              <FiTarget className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-lg font-bold capitalize">{analytics.mostCommonType}</p>
            <Badge className={`${getObjectionBadgeClass(analytics.mostCommonType)} border text-[10px] mt-2`}>{analytics.mostCommonType}</Badge>
          </CardContent>
        </Card>
        <Card className="bg-card border-border shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">Improvement Trend</span>
              <FiTrendingUp className={`w-4 h-4 ${analytics.trend >= 0 ? 'text-emerald-400' : 'text-red-400'}`} />
            </div>
            <p className="text-2xl font-bold">{analytics.trend >= 0 ? '+' : ''}{analytics.trend}%</p>
            <p className="text-xs text-muted-foreground mt-2">{analytics.trend >= 0 ? 'Improving' : 'Declining'} vs earlier</p>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card border-border shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <FiBarChart2 className="w-4 h-4 text-emerald-400" />
            Helpfulness Trend
          </CardTitle>
          <CardDescription>Weekly helpfulness rate over time</CardDescription>
        </CardHeader>
        <CardContent>
          {analytics.weeklyData.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">Not enough data for trend chart</p>
          ) : (
            <div className="space-y-4">
              <div className="relative flex items-end gap-2 pt-6" style={{ height: '200px' }}>
                <div className="absolute left-0 right-0 border-t border-dashed border-emerald-500/30" style={{ bottom: '80%' }}>
                  <span className="absolute -top-4 right-0 text-[10px] text-emerald-400">80% Target</span>
                </div>
                {analytics.weeklyData.map((w, i) => {
                  const heightPercent = (w.rate / 100) * 100
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[10px] text-muted-foreground">{w.rate}%</span>
                      <div className={`w-full max-w-[40px] rounded-t transition-all duration-500 ${w.rate >= 80 ? 'bg-emerald-500' : w.rate >= 50 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ height: `${heightPercent}%`, minHeight: w.rate > 0 ? '4px' : '0px' }} />
                      <span className="text-[9px] text-muted-foreground whitespace-nowrap">{w.week}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-card border-border shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <FiLayers className="w-4 h-4 text-emerald-400" />
            Objection Type Breakdown
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="grid grid-cols-4 gap-2 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold pb-1 border-b border-border">
              <span>Type</span>
              <span className="text-center">Count</span>
              <span className="text-center">Helpful Rate</span>
              <span className="text-right">Status</span>
            </div>
            {Object.entries(analytics.typeCounts).sort((a, b) => b[1].total - a[1].total).map(([type, data], i) => {
              const totalFeedback = data.helpful + data.unhelpful
              const rate = totalFeedback > 0 ? Math.round((data.helpful / totalFeedback) * 100) : 0
              return (
                <div key={i} className="grid grid-cols-4 gap-2 items-center py-1.5">
                  <Badge className={`${getObjectionBadgeClass(type)} border text-[10px] w-fit`}>{type}</Badge>
                  <span className="text-sm text-center">{data.total}</span>
                  <div className="flex items-center gap-2 justify-center">
                    <Progress value={rate} className="h-1.5 w-16" />
                    <span className="text-xs">{rate}%</span>
                  </div>
                  <div className="text-right">
                    {rate >= 70 ? (
                      <span className="text-xs text-emerald-400">Good</span>
                    ) : rate >= 50 ? (
                      <span className="text-xs text-amber-400">Fair</span>
                    ) : (
                      <span className="text-xs text-red-400">Needs Work</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ==================== AGENT STATUS PANEL ====================

function AgentStatusPanel({ activeAgentId }: { activeAgentId: string | null }) {
  return (
    <Card className="bg-card border-border shadow-md">
      <CardContent className="p-3">
        <div className="flex items-center gap-2 mb-2">
          <FiActivity className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-xs font-semibold">Agent Status</span>
        </div>
        <div className="space-y-1.5">
          {AGENTS.map(agent => (
            <div key={agent.id} className="flex items-center gap-2">
              <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-emerald-400 animate-pulse' : 'bg-muted-foreground/30'}`} />
              <span className={`text-[11px] flex-1 ${activeAgentId === agent.id ? 'text-foreground' : 'text-muted-foreground'}`}>{agent.name}</span>
              <span className="text-[10px] text-muted-foreground hidden sm:inline">{agent.purpose}</span>
              {activeAgentId === agent.id && <FiLoader className="w-3 h-3 animate-spin text-emerald-400" />}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// ==================== MAIN PAGE COMPONENT ====================

export default function Page() {
  const [activeScreen, setActiveScreen] = useState('live-assist')
  const [sidebarExpanded, setSidebarExpanded] = useState(false)
  const [sampleMode, setSampleMode] = useState(false)
  const [personas, setPersonas] = useState<Persona[]>([])
  const [sessions, setSessions] = useState<SessionEntry[]>([])
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    setPersonas(loadPersonas())
    setSessions(loadSessions())
  }, [])

  const screenTitles: Record<string, string> = {
    'onboarding': 'Onboarding & Setup',
    'live-assist': 'Live Call Assist',
    'history': 'Session History',
    'analytics': 'Analytics Dashboard',
  }

  if (!mounted) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-3">
          <FiLoader className="w-5 h-5 animate-spin text-emerald-400" />
          <span className="text-sm text-muted-foreground">Loading SalesEdge AI...</span>
        </div>
      </div>
    )
  }

  return (
    <PageErrorBoundary>
      <div className="min-h-screen bg-background text-foreground">
        <SidebarNav activeScreen={activeScreen} onNavigate={setActiveScreen} sidebarExpanded={sidebarExpanded} onToggleSidebar={() => setSidebarExpanded(!sidebarExpanded)} />

        <div className={`transition-all duration-300 ${sidebarExpanded ? 'ml-56' : 'ml-16'}`}>
          <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-lg">
            <div className="flex items-center justify-between px-6 h-14">
              <div className="flex items-center gap-3">
                <h1 className="text-lg font-bold tracking-tight">{screenTitles[activeScreen] ?? 'SalesEdge AI'}</h1>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
                  <Switch id="sample-toggle" checked={sampleMode} onCheckedChange={setSampleMode} />
                </div>
              </div>
            </div>
          </header>

          <main className="p-6">
            {activeScreen === 'onboarding' && (
              <OnboardingScreen personas={personas} setPersonas={setPersonas} sampleMode={sampleMode} />
            )}
            {activeScreen === 'live-assist' && (
              <LiveAssistScreen personas={personas} sessions={sessions} setSessions={setSessions} activeAgentId={activeAgentId} setActiveAgentId={setActiveAgentId} sampleMode={sampleMode} onNavigate={setActiveScreen} />
            )}
            {activeScreen === 'history' && (
              <SessionHistoryScreen sessions={sessions} setSessions={setSessions} activeAgentId={activeAgentId} setActiveAgentId={setActiveAgentId} sampleMode={sampleMode} />
            )}
            {activeScreen === 'analytics' && (
              <AnalyticsScreen sessions={sessions} sampleMode={sampleMode} />
            )}

            <div className="mt-8">
              <AgentStatusPanel activeAgentId={activeAgentId} />
            </div>
          </main>
        </div>
      </div>
    </PageErrorBoundary>
  )
}
