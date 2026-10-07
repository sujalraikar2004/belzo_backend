import React, { useState, useEffect } from 'react';
import {
  Activity,
  Server,
  Database,
  ShieldCheck,
  CheckCircle2,
  Truck,
  Store,
  User,
  RefreshCw,
  Send,
  Terminal,
  ArrowRight,
  Clock,
  CreditCard,
  FileText,
  AlertCircle,
  Key,
  Layers,
  MapPin,
  ExternalLink,
  MessageSquare,
  Navigation,
  UserPlus,
  ShieldAlert,
} from 'lucide-react';

interface HealthData {
  status: string;
  platform?: string;
  uptime: number;
  database: { connected: boolean; mode: string };
  redis: { connected: boolean; mode: string };
  maps?: { routing: string; turnByTurnNavigation: string };
  timestamp: string;
}

interface ChatMessage {
  id: string;
  orderId: string;
  senderId: string;
  senderRole: string;
  senderName: string;
  messageText: string;
  createdAt: string;
}

export default function App() {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [activeTab, setActiveTab] = useState<'console' | 'orders' | 'navigation' | 'chat' | 'onboarding' | 'apiDocs'>('console');
  const [selectedRole, setSelectedRole] = useState<'admin' | 'restaurant' | 'delivery' | 'customer'>('admin');
  const [activeOrders, setActiveOrders] = useState<any[]>([]);
  const [authToken, setAuthToken] = useState<string>('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Chat State
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [newMessageText, setNewMessageText] = useState('');
  const [chatSenderRole, setChatSenderRole] = useState<'CUSTOMER' | 'DELIVERY_PARTNER' | 'ADMIN'>('CUSTOMER');

  // Navigation State
  const [navGuidance, setNavGuidance] = useState<any>(null);

  // API Explorer State
  const [apiEndpoint, setApiEndpoint] = useState('/api/v1/customers/restaurants');
  const [apiMethod, setApiMethod] = useState<'GET' | 'POST'>('GET');
  const [apiBody, setApiBody] = useState('');
  const [apiResponse, setApiResponse] = useState<any>(null);
  const [isLoadingApi, setIsLoadingApi] = useState(false);
  const [otpInput, setOtpInput] = useState('482910');

  // Onboarding Form States
  const [onboardingType, setOnboardingType] = useState<'customer' | 'restaurant' | 'delivery' | 'admin'>('customer');
  const [obName, setObName] = useState('Tanvi Patil');
  const [obEmail, setObEmail] = useState(`tanvi_${Date.now().toString().slice(-4)}@belzo.com`);
  const [obPhone, setObPhone] = useState('+919876500112');
  const [obPassword, setObPassword] = useState('Belzo@123');
  const [obExtra, setObExtra] = useState('Royal Biryani House');

  useEffect(() => {
    fetchHealth();
    loginAsRole('admin');
    fetchActiveOrders();
    fetchChatHistory();
    fetchNavData();
  }, []);

  const fetchHealth = async () => {
    try {
      const res = await fetch('/health');
      if (res.ok) {
        const data = await res.json();
        setHealth(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchActiveOrders = async () => {
    try {
      const res = await fetch('/api/v1/admin/live-operations', {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (res.ok) {
        const json = await res.json();
        setActiveOrders(json.data?.activeOrders || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchChatHistory = async () => {
    try {
      const res = await fetch('/api/v1/orders/ord_sample_active_1/chat', {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (res.ok) {
        const json = await res.json();
        setChatMessages(json.data || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchNavData = async () => {
    try {
      const res = await fetch('/api/v1/delivery/active', {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (res.ok) {
        const json = await res.json();
        setNavGuidance(json.data?.navigation || null);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loginAsRole = async (role: 'admin' | 'restaurant' | 'delivery' | 'customer') => {
    setSelectedRole(role);
    const credentials = {
      admin: { email: 'admin@bitego.com', password: 'BiteGo@123' },
      restaurant: { email: 'spicegarden@bitego.com', password: 'BiteGo@123' },
      delivery: { email: 'rajesh.dp@bitego.com', password: 'BiteGo@123' },
      customer: { email: 'customer@bitego.com', password: 'BiteGo@123' },
    }[role];

    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      });
      const data = await res.json();
      if (data.success && data.data?.tokens?.accessToken) {
        const token = data.data.tokens.accessToken;
        setAuthToken(token);
        setActionMessage(`Authenticated as ${role.toUpperCase()} on Belzo`);
        setTimeout(() => setActionMessage(null), 3000);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const sendChatMessage = async () => {
    if (!newMessageText.trim()) return;

    // Use current role sender ID
    let senderId = 'usr_cust_om';
    let senderName = 'Om Salunke (Customer)';
    if (chatSenderRole === 'DELIVERY_PARTNER') {
      senderId = 'dp_rajesh';
      senderName = 'Rajesh Kumar (Delivery Partner)';
    } else if (chatSenderRole === 'ADMIN') {
      senderId = 'usr_admin_super';
      senderName = 'Aarav (Belzo Ops Admin)';
    }

    try {
      const res = await fetch('/api/v1/orders/ord_sample_active_1/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          text: newMessageText,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setNewMessageText('');
        fetchChatHistory();
        setActionMessage('Message dispatched via Socket.IO');
        setTimeout(() => setActionMessage(null), 3000);
      } else {
        setActionMessage(`Chat error: ${data.message}`);
        setTimeout(() => setActionMessage(null), 4000);
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleRoleOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let endpoint = '/api/v1/auth/register/customer';
      let payload: any = {
        name: obName,
        email: obEmail,
        phone: obPhone,
        password: obPassword,
      };

      if (onboardingType === 'restaurant') {
        endpoint = '/api/v1/auth/register/restaurant';
        payload = {
          ownerName: obName,
          email: obEmail,
          phone: obPhone,
          password: obPassword,
          restaurantName: obExtra || 'Spice Delight',
          cuisine: ['North Indian', 'Biryani'],
          street: 'Indiranagar 100ft Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560038',
          bankAccountNumber: '987654321099',
        };
      } else if (onboardingType === 'delivery') {
        endpoint = '/api/v1/auth/register/delivery';
        payload = {
          name: obName,
          email: obEmail,
          phone: obPhone,
          password: obPassword,
          vehicleType: 'BIKE',
          vehicleModel: obExtra || 'Honda CB Shine',
          registrationNumber: 'KA-05-EX-4422',
          city: 'Bengaluru',
        };
      } else if (onboardingType === 'admin') {
        endpoint = '/api/v1/auth/register/admin';
        payload = {
          name: obName,
          email: obEmail,
          phone: obPhone,
          password: obPassword,
          adminRole: 'OPERATIONS_ADMIN',
          adminSecretKey: 'belzo_admin_secret_2026',
        };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        setActionMessage(`Registered new ${onboardingType.toUpperCase()} successfully on Belzo!`);
        setApiResponse({ status: res.status, data });
        setActiveTab('apiDocs');
      } else {
        setActionMessage(`Error: ${data.message}`);
      }
      setTimeout(() => setActionMessage(null), 4000);
    } catch (err: any) {
      setActionMessage(`Request error: ${err.message}`);
      setTimeout(() => setActionMessage(null), 4000);
    }
  };

  const triggerNextState = async (orderId: string, action: string) => {
    try {
      let endpoint = '';
      let method = 'POST';
      let body: any = {};

      if (action === 'accept') endpoint = `/api/v1/restaurant/orders/${orderId}/accept`;
      else if (action === 'preparing') endpoint = `/api/v1/restaurant/orders/${orderId}/preparing`;
      else if (action === 'ready') endpoint = `/api/v1/restaurant/orders/${orderId}/ready`;
      else if (action === 'reached') endpoint = `/api/v1/delivery/orders/${orderId}/reached-restaurant`;
      else if (action === 'pickedup') endpoint = `/api/v1/delivery/orders/${orderId}/picked-up`;
      else if (action === 'complete') {
        endpoint = `/api/v1/delivery/orders/${orderId}/complete`;
        body = { otp: otpInput };
      }

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (data.success) {
        setActionMessage(`Order transitioned: ${action.toUpperCase()}`);
        fetchActiveOrders();
        fetchNavData();
      } else {
        setActionMessage(`Transition Error: ${data.message}`);
      }
      setTimeout(() => setActionMessage(null), 4000);
    } catch (err: any) {
      setActionMessage(`Request failed: ${err.message}`);
      setTimeout(() => setActionMessage(null), 4000);
    }
  };

  const executeApiRequest = async () => {
    setIsLoadingApi(true);
    setApiResponse(null);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      if (apiMethod === 'POST') headers['Content-Type'] = 'application/json';

      const options: RequestInit = { method: apiMethod, headers };
      if (apiMethod === 'POST' && apiBody) options.body = apiBody;

      const res = await fetch(apiEndpoint, options);
      const data = await res.json();
      setApiResponse({ status: res.status, statusText: res.statusText, data });
    } catch (err: any) {
      setApiResponse({ error: err.message });
    } finally {
      setIsLoadingApi(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans">
      {/* Top Header */}
      <header className="border-b border-neutral-800 bg-neutral-900/60 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-600 to-orange-500 flex items-center justify-center font-black text-xl text-white shadow-lg shadow-orange-600/30">
            BZ
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="font-bold text-lg text-white">Belzo Central Backend</h1>
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                ACTIVE v1.0.0
              </span>
            </div>
            <p className="text-xs text-neutral-400">Single Source of Truth with Free OSM Telemetry & Google Maps Deep Links</p>
          </div>
        </div>

        {/* Global Cluster Status */}
        <div className="flex items-center space-x-3 text-xs font-mono">
          <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-neutral-800/80 border border-neutral-700/60">
            <Server className="w-3.5 h-3.5 text-neutral-400" />
            <span className="text-neutral-300">Port:</span>
            <span className="text-orange-400 font-semibold">3000</span>
          </div>

          <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-neutral-800/80 border border-neutral-700/60">
            <Navigation className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-neutral-300">Maps:</span>
            <span className="text-sky-400 font-semibold">OSM + GMaps Intent</span>
          </div>

          <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-neutral-800/80 border border-neutral-700/60">
            <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-neutral-300">Chat:</span>
            <span className="text-emerald-400 font-semibold">LIVE</span>
          </div>

          <button
            onClick={() => {
              fetchHealth();
              fetchActiveOrders();
              fetchChatHistory();
              fetchNavData();
            }}
            className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 transition-colors"
            title="Refresh All"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Action Toast */}
      {actionMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-neutral-900 border border-orange-500/50 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center space-x-3 text-sm animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-orange-400 shrink-0" />
          <span>{actionMessage}</span>
        </div>
      )}

      {/* Main Container */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Navigation Sidebar */}
        <aside className="w-full md:w-64 border-r border-neutral-800 bg-neutral-900/30 p-4 flex flex-col justify-between shrink-0">
          <div className="space-y-6">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-2">Control Panes</p>
              <nav className="space-y-1">
                <button
                  onClick={() => setActiveTab('console')}
                  className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === 'console'
                      ? 'bg-orange-600/15 text-orange-400 border border-orange-500/30'
                      : 'text-neutral-400 hover:bg-neutral-800/60 hover:text-neutral-200'
                  }`}
                >
                  <Terminal className="w-4 h-4" />
                  <span>Operations Console</span>
                </button>

                <button
                  onClick={() => {
                    setActiveTab('navigation');
                    fetchNavData();
                  }}
                  className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === 'navigation'
                      ? 'bg-orange-600/15 text-orange-400 border border-orange-500/30'
                      : 'text-neutral-400 hover:bg-neutral-800/60 hover:text-neutral-200'
                  }`}
                >
                  <Navigation className="w-4 h-4" />
                  <span>OSM & Deep Links</span>
                </button>

                <button
                  onClick={() => {
                    setActiveTab('chat');
                    fetchChatHistory();
                  }}
                  className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === 'chat'
                      ? 'bg-orange-600/15 text-orange-400 border border-orange-500/30'
                      : 'text-neutral-400 hover:bg-neutral-800/60 hover:text-neutral-200'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Customer ↔ Driver Chat</span>
                </button>

                <button
                  onClick={() => setActiveTab('orders')}
                  className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === 'orders'
                      ? 'bg-orange-600/15 text-orange-400 border border-orange-500/30'
                      : 'text-neutral-400 hover:bg-neutral-800/60 hover:text-neutral-200'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  <span>Live Orders Feed</span>
                </button>

                <button
                  onClick={() => setActiveTab('onboarding')}
                  className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === 'onboarding'
                      ? 'bg-orange-600/15 text-orange-400 border border-orange-500/30'
                      : 'text-neutral-400 hover:bg-neutral-800/60 hover:text-neutral-200'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Role Onboarding & Auth</span>
                </button>

                <button
                  onClick={() => setActiveTab('apiDocs')}
                  className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === 'apiDocs'
                      ? 'bg-orange-600/15 text-orange-400 border border-orange-500/30'
                      : 'text-neutral-400 hover:bg-neutral-800/60 hover:text-neutral-200'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>REST API Explorer</span>
                </button>
              </nav>
            </div>

            {/* Persona Switcher */}
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-2">Simulate Active Actor</p>
              <div className="space-y-1.5">
                {[
                  { id: 'admin', label: 'Super Admin', icon: ShieldCheck, color: 'text-purple-400' },
                  { id: 'restaurant', label: 'Spice Garden (Kitchen)', icon: Store, color: 'text-amber-400' },
                  { id: 'delivery', label: 'Rajesh (Delivery Partner)', icon: Truck, color: 'text-blue-400' },
                  { id: 'customer', label: 'Om Salunke (Customer)', icon: User, color: 'text-emerald-400' },
                ].map((p) => {
                  const Icon = p.icon;
                  return (
                    <button
                      key={p.id}
                      onClick={() => loginAsRole(p.id as any)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors border ${
                        selectedRole === p.id
                          ? 'bg-neutral-800 border-neutral-700 text-white font-medium'
                          : 'border-transparent text-neutral-400 hover:bg-neutral-800/40 hover:text-neutral-300'
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <Icon className={`w-3.5 h-3.5 ${p.color}`} />
                        <span>{p.label}</span>
                      </div>
                      {selectedRole === p.id && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="pt-4 border-t border-neutral-800 text-xs text-neutral-400 space-y-1 font-mono">
            <div className="flex justify-between">
              <span>Platform:</span>
              <span className="text-orange-400 font-semibold">Belzo Ecosystem</span>
            </div>
            <div className="flex justify-between">
              <span>Active Orders:</span>
              <span className="text-emerald-400">{activeOrders.length || 1}</span>
            </div>
            <div className="flex justify-between">
              <span>Map Cost:</span>
              <span className="text-emerald-400">₹0.00 (Free OSM + Intents)</span>
            </div>
          </div>
        </aside>

        {/* Center Content Pane */}
        <main className="flex-1 p-6 overflow-y-auto">
          {/* TAB 1: OPERATIONS CONSOLE */}
          {activeTab === 'console' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight">Belzo Central Infrastructure</h2>
                <p className="text-xs text-neutral-400 mt-1">Single source of truth linking Customer, Restaurant, Delivery Partner, and Admin platforms.</p>
              </div>

              {/* Status Grid */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800">
                  <div className="flex items-center justify-between text-neutral-400 text-xs">
                    <span>Central Server</span>
                    <Server className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-white">UP</div>
                  <div className="text-[11px] text-neutral-500 mt-1 font-mono">Belzo Core v1.0.0</div>
                </div>

                <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800">
                  <div className="flex items-center justify-between text-neutral-400 text-xs">
                    <span>Maps & Geolocation</span>
                    <Navigation className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="mt-2 text-xl font-bold text-white truncate">OSM + Google Intent</div>
                  <div className="text-[11px] text-emerald-400 mt-1 font-mono">Zero Billing Cost</div>
                </div>

                <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800">
                  <div className="flex items-center justify-between text-neutral-400 text-xs">
                    <span>Order Chat</span>
                    <MessageSquare className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-white">ACTIVE</div>
                  <div className="text-[11px] text-neutral-500 mt-1 font-mono">With Admin Moderation</div>
                </div>

                <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800">
                  <div className="flex items-center justify-between text-neutral-400 text-xs">
                    <span>Driver Fleet</span>
                    <Truck className="w-4 h-4 text-purple-400" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-white">3 Online</div>
                  <div className="text-[11px] text-neutral-500 mt-1 font-mono">Bengaluru Cluster</div>
                </div>
              </div>

              {/* Core Architectural Innovation */}
              <div className="p-5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-3">
                <div className="flex items-center space-x-2 text-orange-400 font-semibold text-sm">
                  <Navigation className="w-4 h-4" />
                  <span>Cost-Effective Geolocation Architecture</span>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Instead of paying thousands of dollars every month for proprietary Google Maps JavaScript SDKs, Belzo uses free <strong>OpenStreetMap (OSM)</strong> and <strong>OSRM</strong> for driver location coordinates, customer distance estimation, and ETA calculation. When the delivery driver needs turn-by-turn voice navigation on the road, the backend provides a <strong>Google Maps Mobile Deep Link Intent</strong> that launches the native Google Maps app directly in navigation mode with zero API key or billing required!
                </p>
              </div>

              {/* Connected Apps Grid */}
              <div className="p-5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-4">
                <h3 className="font-semibold text-sm text-white">Ecosystem API Channels</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800/80 flex items-center justify-between">
                    <div>
                      <div className="font-medium text-neutral-200">1. Customer Mobile App</div>
                      <div className="text-neutral-500 font-mono text-[11px] mt-0.5">/api/v1/customers/*</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px]">
                      Menu & Chat
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800/80 flex items-center justify-between">
                    <div>
                      <div className="font-medium text-neutral-200">2. Restaurant Partner Web App</div>
                      <div className="text-neutral-500 font-mono text-[11px] mt-0.5">/api/v1/restaurant/*</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px]">
                      Kitchen Orders
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800/80 flex items-center justify-between">
                    <div>
                      <div className="font-medium text-neutral-200">3. Delivery Partner Mobile App</div>
                      <div className="text-neutral-500 font-mono text-[11px] mt-0.5">/api/v1/delivery/*</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px]">
                      OSM & Google Intent
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800/80 flex items-center justify-between">
                    <div>
                      <div className="font-medium text-neutral-200">4. Admin Web Application</div>
                      <div className="text-neutral-500 font-mono text-[11px] mt-0.5">/api/v1/admin/*</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px]">
                      Chat Oversight & Audit
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: NAVIGATION & GOOGLE MAPS DEEP LINKS */}
          {activeTab === 'navigation' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-white tracking-tight">OpenStreetMap & Google Maps Deep Links</h2>
                  <p className="text-xs text-neutral-400 mt-1">Real-time coordinates telemetry from OpenStreetMap paired with instant mobile navigation intents.</p>
                </div>
                <button
                  onClick={fetchNavData}
                  className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs text-neutral-200 flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh Telemetry</span>
                </button>
              </div>

              {/* Architecture Explanation Card */}
              <div className="p-4 rounded-xl bg-sky-950/20 border border-sky-800/40 text-xs space-y-2">
                <div className="flex items-center space-x-2 text-sky-400 font-semibold">
                  <Navigation className="w-4 h-4" />
                  <span>How Belzo Delivers Free Navigation</span>
                </div>
                <p className="text-neutral-300 leading-relaxed">
                  1. The driver app sends GPS updates via <code className="font-mono text-sky-300">POST /api/v1/delivery/location</code>.<br />
                  2. Route distance, duration, and geometry are calculated via <strong>OSRM / OpenStreetMap</strong> (100% free).<br />
                  3. When the driver taps <strong>"Start Navigation"</strong>, the app launches the deep link below, which opens native Google Maps in turn-by-turn driving mode without requiring any paid Google API keys!
                </p>
              </div>

              {navGuidance ? (
                <div className="p-5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-5">
                  <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                    <div>
                      <div className="text-xs text-neutral-500 uppercase tracking-wider font-mono">Active Transit Order</div>
                      <div className="font-bold text-base text-orange-400 font-mono mt-0.5">{navGuidance.orderNumber}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-sky-500/10 text-sky-400 border border-sky-500/30 text-xs font-mono font-medium">
                      Navigating to: {navGuidance.activeTarget}
                    </span>
                  </div>

                  {/* Telemetry info */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800">
                      <span className="text-neutral-500 block mb-1">Driver Coordinates (OSM):</span>
                      <span className="font-mono text-neutral-200">
                        {navGuidance.currentDriverLocation.coordinates[1].toFixed(4)}° N, {navGuidance.currentDriverLocation.coordinates[0].toFixed(4)}° E
                      </span>
                    </div>

                    <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800">
                      <span className="text-neutral-500 block mb-1">Distance & Duration (OSRM):</span>
                      <span className="font-mono text-emerald-400 font-semibold">
                        {navGuidance.osmRouting.distanceKm} km (~{navGuidance.osmRouting.durationMinutes} mins)
                      </span>
                    </div>

                    <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800">
                      <span className="text-neutral-500 block mb-1">Destination Address:</span>
                      <span className="text-neutral-300 truncate block">
                        {navGuidance.activeTarget === 'RESTAURANT' ? navGuidance.pickupRestaurant.name : navGuidance.dropoffCustomer.address}
                      </span>
                    </div>
                  </div>

                  {/* Clickable Deep Links */}
                  <div className="space-y-3 pt-2">
                    <div className="text-xs font-semibold text-neutral-300">Generated Mobile Navigation Deep Links:</div>

                    <div className="p-4 rounded-lg bg-neutral-950 border border-neutral-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-medium text-white flex items-center gap-1.5">
                            <ExternalLink className="w-3.5 h-3.5 text-orange-400" />
                            <span>1. Google Maps Universal Navigation URL</span>
                          </div>
                          <div className="text-[11px] text-neutral-500 font-mono mt-0.5 truncate max-w-xl">
                            {navGuidance.deepLinks.toCustomer.googleMapsWebUrl}
                          </div>
                        </div>
                        <a
                          href={navGuidance.deepLinks.toCustomer.googleMapsWebUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded text-xs font-medium shrink-0"
                        >
                          Launch Google Maps
                        </a>
                      </div>

                      <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-medium text-neutral-300">2. Android App Direct Intent: </span>
                          <code className="text-sky-300 font-mono text-[11px] ml-1">
                            {navGuidance.deepLinks.toCustomer.googleMapsAppIntent}
                          </code>
                        </div>
                        <span className="text-neutral-500 text-[10px]">Opens Turn-by-Turn in App</span>
                      </div>

                      <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-medium text-neutral-300">3. iOS Apple Maps Intent: </span>
                          <code className="text-sky-300 font-mono text-[11px] ml-1">
                            {navGuidance.deepLinks.toCustomer.appleMapsUrl}
                          </code>
                        </div>
                        <span className="text-neutral-500 text-[10px]">Native Apple Maps Fallback</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-400 text-sm">
                  Click 'Simulate Active Actor' &gt; 'Delivery Partner' and accept an offer to view live navigation deep links.
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ORDER CHAT & MODERATION */}
          {activeTab === 'chat' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-white tracking-tight">Order Chat System</h2>
                  <p className="text-xs text-neutral-400 mt-1">Real-time messaging between Customer and Delivery Partner with Admin moderation controls.</p>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-xs text-neutral-400">Post as:</span>
                  <select
                    value={chatSenderRole}
                    onChange={(e) => setChatSenderRole(e.target.value as any)}
                    className="bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs text-orange-400 font-mono"
                  >
                    <option value="CUSTOMER">Customer (Om)</option>
                    <option value="DELIVERY_PARTNER">Driver (Rajesh)</option>
                    <option value="ADMIN">Belzo Admin (Intervention)</option>
                  </select>
                </div>
              </div>

              {/* Chat Thread Container */}
              <div className="rounded-xl bg-neutral-900 border border-neutral-800 overflow-hidden flex flex-col h-[460px]">
                {/* Header */}
                <div className="p-4 border-b border-neutral-800 bg-neutral-950/40 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-8 h-8 rounded-full bg-orange-600/20 text-orange-400 flex items-center justify-center font-bold text-xs">
                      💬
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white">Order BG-26-10492 Conversation</div>
                      <div className="text-[11px] text-neutral-400">Om Salunke (Customer) ↔ Rajesh Kumar (Delivery Partner)</div>
                    </div>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    Active Handshake
                  </span>
                </div>

                {/* Messages Body */}
                <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-neutral-950/20">
                  {chatMessages.map((msg) => {
                    const isCust = msg.senderRole === 'CUSTOMER';
                    const isAdmin = msg.senderRole === 'ADMIN';

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isAdmin
                            ? 'items-center my-2'
                            : isCust
                            ? 'items-start'
                            : 'items-end'
                        }`}
                      >
                        <span className="text-[10px] text-neutral-500 font-mono mb-1">
                          {msg.senderName} • {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <div
                          className={`max-w-md px-3.5 py-2 rounded-2xl text-xs leading-relaxed ${
                            isAdmin
                              ? 'bg-purple-900/40 border border-purple-600/40 text-purple-200 text-center rounded-xl'
                              : isCust
                              ? 'bg-neutral-800 border border-neutral-700 text-neutral-100 rounded-bl-sm'
                              : 'bg-orange-600 text-white rounded-br-sm'
                          }`}
                        >
                          {msg.messageText}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Input Bar */}
                <div className="p-3 border-t border-neutral-800 bg-neutral-950/60 flex items-center space-x-2">
                  <input
                    type="text"
                    value={newMessageText}
                    onChange={(e) => setNewMessageText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && sendChatMessage()}
                    placeholder={`Type message as ${chatSenderRole}...`}
                    className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-orange-500"
                  />
                  <button
                    onClick={sendChatMessage}
                    className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                </div>
              </div>

              {/* Admin Moderation Note */}
              <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-neutral-400 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <ShieldCheck className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>Admin can audit chat logs, remove inappropriate messages, or send official support intervention messages into the thread at any time.</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: LIVE ORDERS FEED */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-white tracking-tight">Active Belzo Orders</h2>
                  <p className="text-xs text-neutral-400 mt-1">Live synchronized orders across customer, kitchen, driver and admin.</p>
                </div>
                <button
                  onClick={fetchActiveOrders}
                  className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs text-neutral-200 flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh Queue</span>
                </button>
              </div>

              {activeOrders.length === 0 ? (
                <div className="p-8 text-center rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-400 text-sm">
                  No active orders right now.
                </div>
              ) : (
                <div className="space-y-4">
                  {activeOrders.map((order) => (
                    <div
                      key={order.id}
                      className="p-5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-3">
                        <div className="flex items-center space-x-3">
                          <span className="font-mono text-sm font-bold text-orange-400">
                            {order.orderNumber}
                          </span>
                          <span className="text-xs text-neutral-400">
                            Customer: <strong className="text-neutral-200">{order.customerName}</strong> ({order.customerPhone})
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-md bg-orange-600/10 text-orange-400 border border-orange-500/30 text-xs font-mono font-semibold">
                          {order.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800/80">
                          <span className="text-neutral-500 block mb-1">Restaurant:</span>
                          <span className="text-neutral-200 font-medium">{order.restaurantName}</span>
                        </div>
                        <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800/80">
                          <span className="text-neutral-500 block mb-1">Total Bill:</span>
                          <span className="text-emerald-400 font-medium font-mono">₹{order.pricing.total} ({order.paymentStatus})</span>
                        </div>
                        <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800/80">
                          <span className="text-neutral-500 block mb-1">Delivery Verification OTP:</span>
                          <span className="text-amber-400 font-bold font-mono text-sm">{order.deliveryOtp}</span>
                        </div>
                      </div>

                      {/* Quick Actions */}
                      <div className="pt-2 border-t border-neutral-800 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-neutral-400 mr-2">State Transition Actions:</span>

                        {order.status === 'PAYMENT_CONFIRMED' && (
                          <button
                            onClick={() => triggerNextState(order.id, 'accept')}
                            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded text-xs"
                          >
                            Accept Order (Restaurant)
                          </button>
                        )}

                        {order.status === 'RESTAURANT_ACCEPTED' && (
                          <button
                            onClick={() => triggerNextState(order.id, 'preparing')}
                            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded text-xs"
                          >
                            Start Cooking (Kitchen)
                          </button>
                        )}

                        {order.status === 'PREPARING' && (
                          <button
                            onClick={() => triggerNextState(order.id, 'ready')}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs"
                          >
                            Mark Ready (Dispatches Driver)
                          </button>
                        )}

                        {order.status === 'PARTNER_ACCEPTED' && (
                          <button
                            onClick={() => triggerNextState(order.id, 'reached')}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs"
                          >
                            Driver Arrived at Restaurant
                          </button>
                        )}

                        {order.status === 'PARTNER_REACHED_RESTAURANT' && (
                          <button
                            onClick={() => triggerNextState(order.id, 'pickedup')}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs"
                          >
                            Food Picked Up
                          </button>
                        )}

                        {order.status === 'OUT_FOR_DELIVERY' && (
                          <div className="flex items-center space-x-2">
                            <input
                              type="text"
                              value={otpInput}
                              onChange={(e) => setOtpInput(e.target.value)}
                              placeholder="6-Digit OTP"
                              className="px-2 py-1 rounded bg-neutral-950 border border-neutral-700 text-xs w-28 font-mono text-center"
                            />
                            <button
                              onClick={() => triggerNextState(order.id, 'complete')}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold"
                            >
                              Verify OTP & Complete Delivery
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ROLE ONBOARDING & AUTH */}
          {activeTab === 'onboarding' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight">Role-Specific Onboarding & Authentication</h2>
                <p className="text-xs text-neutral-400 mt-1">Dedicated registration and profile generation for all four Belzo platform roles.</p>
              </div>

              <div className="flex space-x-2 border-b border-neutral-800 pb-3">
                {[
                  { id: 'customer', label: '1. Customer App' },
                  { id: 'restaurant', label: '2. Restaurant Partner' },
                  { id: 'delivery', label: '3. Delivery Partner' },
                  { id: 'admin', label: '4. Platform Admin' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      setOnboardingType(t.id as any);
                      if (t.id === 'restaurant') setObExtra('Paradise Biryani Express');
                      else if (t.id === 'delivery') setObExtra('Honda Activa 6G');
                      else setObExtra('');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      onboardingType === t.id
                        ? 'bg-orange-600 text-white font-semibold'
                        : 'bg-neutral-900 text-neutral-400 hover:bg-neutral-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="p-6 rounded-xl bg-neutral-900 border border-neutral-800 max-w-2xl">
                <form onSubmit={handleRoleOnboarding} className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-neutral-400 mb-1">
                        {onboardingType === 'restaurant' ? 'Owner Name' : 'Full Name'}
                      </label>
                      <input
                        type="text"
                        value={obName}
                        onChange={(e) => setObName(e.target.value)}
                        className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-white"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-neutral-400 mb-1">Email Address</label>
                      <input
                        type="email"
                        value={obEmail}
                        onChange={(e) => setObEmail(e.target.value)}
                        className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-white font-mono"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-neutral-400 mb-1">Phone Number (+91)</label>
                      <input
                        type="text"
                        value={obPhone}
                        onChange={(e) => setObPhone(e.target.value)}
                        className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-white font-mono"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-neutral-400 mb-1">Password</label>
                      <input
                        type="password"
                        value={obPassword}
                        onChange={(e) => setObPassword(e.target.value)}
                        className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-white"
                        required
                      />
                    </div>
                  </div>

                  {onboardingType === 'restaurant' && (
                    <div>
                      <label className="block text-neutral-400 mb-1">Restaurant Trade Name</label>
                      <input
                        type="text"
                        value={obExtra}
                        onChange={(e) => setObExtra(e.target.value)}
                        placeholder="e.g. Royal Punjabi Dhaba"
                        className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-white"
                        required
                      />
                      <span className="text-[11px] text-neutral-500 mt-1 block">
                        Will be created in PENDING_APPROVAL status until Admin verifies food licenses.
                      </span>
                    </div>
                  )}

                  {onboardingType === 'delivery' && (
                    <div>
                      <label className="block text-neutral-400 mb-1">Vehicle Model & Type</label>
                      <input
                        type="text"
                        value={obExtra}
                        onChange={(e) => setObExtra(e.target.value)}
                        placeholder="e.g. Hero Splendor Plus"
                        className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-white"
                        required
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-lg font-semibold text-xs transition-colors mt-2"
                  >
                    Submit {onboardingType.toUpperCase()} Registration
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 6: REST API EXPLORER */}
          {activeTab === 'apiDocs' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight">Interactive REST API Explorer</h2>
                <p className="text-xs text-neutral-400 mt-1">Execute live HTTP requests against the Belzo backend endpoints.</p>
              </div>

              <div className="p-5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-4">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <select
                    value={apiMethod}
                    onChange={(e) => setApiMethod(e.target.value as any)}
                    className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-xs font-mono font-semibold text-orange-400"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                  </select>

                  <input
                    type="text"
                    value={apiEndpoint}
                    onChange={(e) => setApiEndpoint(e.target.value)}
                    className="flex-1 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-xs font-mono text-neutral-200"
                  />

                  <button
                    onClick={executeApiRequest}
                    disabled={isLoadingApi}
                    className="px-4 py-2 bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isLoadingApi ? 'Calling...' : 'Execute'}</span>
                  </button>
                </div>

                {/* Presets */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-neutral-500">Presets:</span>
                  <button
                    onClick={() => {
                      setApiMethod('GET');
                      setApiEndpoint('/api/v1/customers/restaurants');
                      setApiBody('');
                    }}
                    className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-mono text-[11px]"
                  >
                    GET /restaurants
                  </button>
                  <button
                    onClick={() => {
                      setApiMethod('GET');
                      setApiEndpoint('/api/v1/delivery/active');
                      setApiBody('');
                    }}
                    className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-mono text-[11px]"
                  >
                    GET /delivery/active (Nav Links)
                  </button>
                  <button
                    onClick={() => {
                      setApiMethod('GET');
                      setApiEndpoint('/api/v1/orders/ord_sample_active_1/chat');
                      setApiBody('');
                    }}
                    className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-mono text-[11px]"
                  >
                    GET /chat
                  </button>
                  <button
                    onClick={() => {
                      setApiMethod('GET');
                      setApiEndpoint('/api/v1/admin/dashboard');
                      setApiBody('');
                    }}
                    className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-mono text-[11px]"
                  >
                    GET /admin/dashboard
                  </button>
                  <button
                    onClick={() => {
                      setApiMethod('GET');
                      setApiEndpoint('/health');
                      setApiBody('');
                    }}
                    className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-mono text-[11px]"
                  >
                    GET /health
                  </button>
                </div>

                {/* Response Viewer */}
                <div>
                  <label className="block text-[11px] font-mono text-neutral-400 mb-1">Response Inspector</label>
                  <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-4 font-mono text-xs text-neutral-300 max-h-80 overflow-y-auto">
                    {apiResponse ? (
                      <pre className="whitespace-pre-wrap">{JSON.stringify(apiResponse, null, 2)}</pre>
                    ) : (
                      <span className="text-neutral-600">// Click Execute to test this endpoint</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
