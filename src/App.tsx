import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CalendarDays,
  FileStack,
  LayoutDashboard,
  LogOut,
  Menu,
  PhoneCall,
  PhoneIncoming,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type { AuthStatus, DashboardSnapshot, UserProfile } from './types';
import { apiFetch, setAuthToken, setOnUnauthorized } from './lib/api';
import { AuthPage } from './components/AuthPage';
import { OverviewView, type NavTab } from './components/OverviewView';
import { VoiceAgentView } from './components/VoiceAgentView';
import { PropertiesView } from './components/PropertiesView';
import { KnowledgeBaseView } from './components/KnowledgeBaseView';
import { LeadsView } from './components/LeadsView';
import { CallsView } from './components/CallsView';
import { AppointmentsView } from './components/AppointmentsView';
import { ComplianceView } from './components/ComplianceView';

const NAV_ITEMS: Array<{ key: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'voice', label: 'Voice Agent', icon: PhoneCall },
  { key: 'properties', label: 'Properties', icon: Building2 },
  { key: 'knowledge', label: 'Knowledge Base', icon: FileStack },
  { key: 'leads', label: 'Leads', icon: Users },
  { key: 'calls', label: 'Calls', icon: PhoneIncoming },
  { key: 'appointments', label: 'Appointments', icon: CalendarDays },
  { key: 'settings', label: 'Settings', icon: Settings },
];

function AcmaMark() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7" fill="#142C32" stroke="#B89253" strokeOpacity="0.45" />
      <path d="M8 23L16 8.5L24 23" stroke="#E5C890" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11.6 18.2H20.4" stroke="#E5C890" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M16 18.2V23" stroke="#5EEAD4" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.85" />
    </svg>
  );
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [hasAccounts, setHasAccounts] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [data, setData] = useState<DashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Cross-view handoff context
  const [preselectedCustomerId, setPreselectedCustomerId] = useState<string | null>(null);
  const [preselectedPropertyId, setPreselectedPropertyId] = useState<string | null>(null);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);

  const handleSignOut = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout
    }
    setAuthToken(null);
    setCurrentUser(null);
    setData(null);
    setHasAccounts(true);
    setActiveTab('overview');
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthToken(null);
      setCurrentUser(null);
      setData(null);
    });
    return () => setOnUnauthorized(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((status: AuthStatus) => {
        if (cancelled) return;
        setHasAccounts(Boolean(status.has_accounts));
        setCurrentUser(status.user ?? null);
      })
      .catch(() => {
        if (!cancelled) setHasAccounts(false);
      })
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/dashboard');
      if (!res.ok) throw new Error('Unable to load workspace data.');
      const snapshot = (await res.json()) as DashboardSnapshot;
      setData(snapshot);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach backend server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentUser) {
      void loadDashboard();
    }
  }, [currentUser, loadDashboard]);

  function navigateTo(tab: NavTab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    if (tab !== 'voice') setPreselectedCustomerId(null);
    if (tab !== 'appointments') setPreselectedPropertyId(null);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F3EF] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <AcmaMark />
          <span className="font-display text-lg text-[#0D1F23]">ACMA Real Estate Company</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthPage
        hasAccounts={hasAccounts}
        onAuthenticated={(user) => {
          setHasAccounts(true);
          setCurrentUser(user);
        }}
      />
    );
  }

  const activeNav = NAV_ITEMS.find((n) => n.key === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F4F3EF] text-[#0D1F23] flex">
      {/* Desktop Architectural Obsidian Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0D1F23] text-slate-200 sticky top-0 h-screen border-r border-white/[0.06]">
        <div className="h-20 px-6 flex items-center gap-3 border-b border-white/[0.08]">
          <button
            type="button"
            onClick={() => navigateTo('overview')}
            className="flex items-center gap-3 text-left group whitespace-nowrap"
          >
            <AcmaMark />
            <div className="leading-tight">
              <span className="font-display text-lg font-medium tracking-tight text-[#FAF8F4] block">
                ACMA
              </span>
              <span className="text-[11px] text-[#B8C6C9] tracking-wide block">
                Real Estate Company
              </span>
            </div>
          </button>
        </div>

        <nav className="flex-1 px-3.5 py-6 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigateTo(item.key)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-white/[0.11] text-[#FAF8F4] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : 'text-[#A9BABC] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive ? 'text-[#DFBE82]' : 'text-[#7F9699]'
                  }`}
                  strokeWidth={1.75}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mx-3.5 mb-4 space-y-3">
          <div className="rounded-xl bg-white/[0.05] border border-white/[0.08] p-4">
            <p className="text-xs font-medium text-[#FAF8F4] truncate">{currentUser.name}</p>
            <p className="mt-0.5 text-[11px] text-[#9EB0B3] truncate">{currentUser.email}</p>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-[#FAF8F4] hover:bg-white/[0.14] transition-colors"
            >
              <LogOut className="h-3.5 w-3.5 text-[#DFBE82]" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-[#0D1F23] text-slate-200 h-full border-r border-white/[0.08] flex flex-col">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <AcmaMark />
                <div className="leading-tight">
                  <span className="font-display text-base font-medium text-[#FAF8F4] block">
                    ACMA
                  </span>
                  <span className="text-[10px] text-[#B8C6C9] block">Real Estate Company</span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-[#A9BABC] hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigateTo(item.key)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-white/[0.11] text-[#FAF8F4]' : 'text-[#A9BABC] hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#DFBE82]' : 'text-[#7F9699]'}`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/[0.08]">
              <p className="text-xs font-medium text-[#FAF8F4] truncate">{currentUser.name}</p>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-medium text-[#FAF8F4]"
              >
                <LogOut className="h-3.5 w-3.5 text-[#DFBE82]" />
                Sign Out
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss navigation backdrop"
            className="flex-1 bg-[#071214]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-[#E4E1D9] bg-[#F4F3EF]/90 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg border border-[#DAD6CC] bg-white p-2 text-[#0D1F23] hover:bg-[#FAF9F6]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 hidden sm:inline">ACMA Workspace</span>
              <span className="text-[#C7C2B6] hidden sm:inline">/</span>
              <span className="font-semibold text-[#0D1F23] whitespace-nowrap">{activeNav.label}</span>
            </nav>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('voice')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0D1F23] px-4 py-2 text-xs font-medium text-[#FAF8F4] transition-all hover:bg-[#163137] shadow-xs whitespace-nowrap shrink-0"
          >
            <PhoneCall className="h-3.5 w-3.5 text-[#DFBE82]" />
            Start Call
          </button>
        </header>

        <main className="flex-1 px-4 py-7 sm:px-8 sm:py-9 max-w-[1400px] w-full mx-auto">
          {loading && !data ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-56 w-full rounded-2xl bg-[#E7E4DC]" />
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-24 rounded-xl bg-[#E7E4DC]/80" />
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="h-72 rounded-xl bg-[#E7E4DC]/80" />
                <div className="h-72 rounded-xl bg-[#E7E4DC]/80" />
              </div>
            </div>
          ) : error && !data ? (
            <div className="acma-card p-8 max-w-md">
              <h2 className="font-display text-xl font-medium text-[#0D1F23]">Unable to load workspace</h2>
              <p className="mt-2 text-sm text-slate-600">{error}</p>
              <button
                type="button"
                onClick={() => void loadDashboard()}
                className="mt-5 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0D645D]"
              >
                Retry Connection
              </button>
            </div>
          ) : data ? (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  data={data}
                  onNavigate={navigateTo}
                  onInspectCall={(callId) => {
                    setSelectedCallId(callId);
                    setActiveTab('calls');
                  }}
                  onBookProperty={(propertyId) => {
                    setPreselectedPropertyId(propertyId);
                    setActiveTab('appointments');
                  }}
                />
              )}

              {activeTab === 'voice' && (
                <VoiceAgentView
                  customers={data.customers}
                  leads={data.leads}
                  properties={data.properties}
                  settings={data.settings}
                  preselectedCustomerId={preselectedCustomerId}
                  onRefresh={loadDashboard}
                  onCallSaved={(callId) => {
                    setSelectedCallId(callId);
                    setActiveTab('calls');
                  }}
                />
              )}

              {activeTab === 'properties' && (
                <PropertiesView
                  properties={data.properties}
                  onRefresh={loadDashboard}
                  onScheduleVisit={(propertyId) => {
                    setPreselectedPropertyId(propertyId);
                    setActiveTab('appointments');
                  }}
                />
              )}

              {activeTab === 'knowledge' && (
                <KnowledgeBaseView
                  documents={data.documents}
                  chunkCount={data.chunk_count}
                  embeddingEngine={data.embedding_engine}
                  onRefresh={loadDashboard}
                />
              )}

              {activeTab === 'leads' && (
                <LeadsView
                  leads={data.leads}
                  customers={data.customers}
                  onRefresh={loadDashboard}
                  onCallCustomer={(customerId) => {
                    setPreselectedCustomerId(customerId);
                    setActiveTab('voice');
                  }}
                />
              )}

              {activeTab === 'calls' && (
                <CallsView calls={data.calls} initialSelectedCallId={selectedCallId} />
              )}

              {activeTab === 'appointments' && (
                <AppointmentsView
                  appointments={data.appointments}
                  properties={data.properties}
                  preselectedPropertyId={preselectedPropertyId}
                  onRefresh={loadDashboard}
                />
              )}

              {activeTab === 'settings' && (
                <ComplianceView settings={data.settings} onRefresh={loadDashboard} />
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
