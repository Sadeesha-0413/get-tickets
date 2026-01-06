import React, { useState, useEffect, useRef } from 'react';
import { 
  Printer, PartyPopper, Calendar, MapPin, 
  User, Plus, Trash2, CheckCircle2, 
  Clock, ShieldCheck, Share2, 
  FileText, CheckCircle, XCircle, ChevronRight,
  Download, UserPlus, Fingerprint, CreditCard,
  AlertCircle, Upload, Image as ImageIcon, Eye,
  Ticket as TicketIcon, Info, Layers, Zap, Hash, Settings,
  Lock, Unlock, Key
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, collection, doc, setDoc, 
  onSnapshot, addDoc, updateDoc, deleteDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { 
  getAuth, signInAnonymously, signInWithCustomToken, 
  onAuthStateChanged 
} from 'firebase/auth';

/**
 * CONFIGURATION NOTE:
 * When hosting yourself, replace window.__firebase_config with your 
 * actual Firebase configuration object from the Firebase Console.
 */
const firebaseConfig = typeof window.__firebase_config !== 'undefined' 
  ? JSON.parse(window.__firebase_config) 
  : {
      apiKey: "AIzaSyAD0kLjzBAVK1H9f7XeWnwaR0i7u2PHoBw",
  authDomain: "project02-939da.firebaseapp.com",
  projectId: "project02-939da",
  storageBucket: "project02-939da.firebasestorage.app",
  messagingSenderId: "218467502070",
  appId: "1:218467502070:web:240806e45f8932268a29d7",
  measurementId: "G-X6CRPSXTP9"
    };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof window.__app_id !== 'undefined' ? window.__app_id : 'class-party-prod';

const App = () => {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('member'); // 'member' or 'admin'
  const [adminTab, setAdminTab] = useState('dashboard');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);

  const [eventDetails, setEventDetails] = useState({
    title: "Class Year-End Party",
    date: "June 15, 2024",
    time: "6:00 PM - 10:00 PM",
    location: "Grand Ballroom, City Hotel",
    prefix: "CP-24-",
    adminPass: "admin123" // Default password
  });

  const [members, setMembers] = useState([]);
  const [registerName, setRegisterName] = useState("");
  const [isRegistering, setIsRegistering] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notification, setNotification] = useState("");
  const [previewSlipId, setPreviewSlipId] = useState(null);
  
  // Bulk Generation State
  const [bulkCount, setBulkCount] = useState(10);
  const [bulkPrefix, setBulkPrefix] = useState("Guest");
  const [bulkStartNum, setBulkStartNum] = useState(1);

  const activeTicket = members.find(m => m.id === selectedTicketId);

  // 1. Initialize Auth
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof window.__initial_auth_token !== 'undefined' && window.__initial_auth_token) {
          await signInWithCustomToken(auth, window.__initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) { console.error("Auth error:", error); }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsubscribe();
  }, []);

  // 2. Sync Settings and Member List
  useEffect(() => {
    if (!user) return;
    
    // Sync Config
    const eventDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'config');
    const unsubSettings = onSnapshot(eventDocRef, (docSnap) => {
      if (docSnap.exists()) setEventDetails(prev => ({ ...prev, ...docSnap.data() }));
    }, (err) => console.error("Settings sync error:", err));

    // Sync Tickets
    const membersColRef = collection(db, 'artifacts', appId, 'public', 'data', 'tickets');
    const unsubMembers = onSnapshot(membersColRef, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: String(doc.id), ...doc.data() }));
      // Sort numerically by the 'number' field
      setMembers(docs.sort((a, b) => String(a.number || "").localeCompare(String(b.number || ""), undefined, {numeric: true})));
      setIsLoading(false);
    }, (err) => {
      console.error("Firestore sync error:", err);
      setIsLoading(false);
    });

    return () => { unsubSettings(); unsubMembers(); };
  }, [user]);

  const showNotification = (msg) => {
    setNotification(String(msg));
    setTimeout(() => setNotification(""), 3000);
  };

  // --- ACTIONS ---

  const handleAdminAuth = (e) => {
    e.preventDefault();
    if (passwordInput === eventDetails.adminPass) {
      setIsAdminAuthenticated(true);
      setShowPasswordPrompt(false);
      setView('admin');
      setPasswordInput("");
      showNotification("Admin access granted");
    } else {
      showNotification("Incorrect password!");
    }
  };

  const switchView = (targetView) => {
    if (targetView === 'admin' && !isAdminAuthenticated) {
      setShowPasswordPrompt(true);
    } else {
      setView(targetView);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!registerName.trim() || !user) return;
    if (members.some(m => m.name.toLowerCase() === registerName.toLowerCase())) {
      showNotification("Name already registered!");
      return;
    }
    
    // Find next sequential number
    const maxNum = members.reduce((max, m) => {
      const n = parseInt(m.number);
      return isNaN(n) ? max : Math.max(max, n);
    }, 0);
    const nextNum = (maxNum + 1).toString().padStart(3, '0');
    
    const newDoc = {
      name: String(registerName),
      number: String(nextNum),
      status: 'pending',
      slipStatus: 'none',
      slipData: null,
      slipType: null,
      createdAt: serverTimestamp()
    };
    const docRef = await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'tickets'), newDoc);
    setSelectedTicketId(docRef.id);
    setIsRegistering(false);
    setRegisterName("");
    showNotification("Registration Successful!");
  };

  const handleBulkGenerate = async () => {
    if (!user || bulkCount <= 0) return;
    setIsLoading(true);
    try {
      const ticketsColRef = collection(db, 'artifacts', appId, 'public', 'data', 'tickets');
      for (let i = 0; i < bulkCount; i++) {
        const num = (bulkStartNum + i).toString().padStart(3, '0');
        await addDoc(ticketsColRef, {
          name: `${bulkPrefix} ${num}`,
          number: num,
          status: 'pending',
          slipStatus: 'none',
          slipData: null,
          slipType: null,
          createdAt: serverTimestamp()
        });
      }
      showNotification(`Generated ${bulkCount} tickets!`);
    } catch (e) {
      console.error(e);
      showNotification("Error during generation.");
    }
    setIsLoading(false);
  };

  const handleFileUpload = (e, ticketId) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 800000) {
      showNotification("File too large! Max 800KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target.result;
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'tickets', ticketId), {
        slipData: base64,
        slipType: file.type,
        slipStatus: 'submitted'
      });
      showNotification("Proof submitted!");
    };
    reader.readAsDataURL(file);
  };

  const verifySlip = async (ticketId, isVerified) => {
    await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'tickets', ticketId), { 
      slipStatus: isVerified ? 'verified' : 'rejected' 
    });
    showNotification(isVerified ? "Ticket Activated!" : "Proof Rejected");
  };

  const updateSetting = async (field, value) => {
    await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'config'), { [field]: value }, { merge: true });
    showNotification(`Updated ${field}`);
  };

  // --- SUB-COMPONENTS ---

  const MemberPortal = () => {
    const getStatusStep = (ticket) => {
      if (!ticket) return 1;
      if (ticket.slipStatus === 'verified') return 3;
      if (ticket.slipStatus === 'submitted') return 2;
      return 1;
    };

    return (
      <div className="max-w-xl mx-auto px-4 py-8 no-print min-h-[90vh]">
        {!activeTicket ? (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex items-center gap-4 overflow-hidden relative">
              <div className="absolute top-0 right-0 p-2 opacity-5"><PartyPopper size={120} /></div>
              <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-lg">
                <Calendar size={32} />
              </div>
              <div>
                <h3 className="font-black text-slate-900 leading-tight uppercase tracking-tight">{eventDetails.title}</h3>
                <p className="text-sm text-slate-500 mt-1 flex items-center gap-1">
                  <MapPin size={12} className="text-indigo-500" /> {eventDetails.location}
                </p>
              </div>
            </div>

            <div className="text-center">
              <h1 className="text-4xl font-black text-slate-900 tracking-tight mb-2">Join the Party</h1>
              <p className="text-slate-500 text-sm">Register your name or select from the list below</p>
            </div>

            <div className="space-y-4">
              <button 
                onClick={() => setIsRegistering(true)}
                className="w-full flex items-center justify-center gap-3 p-6 bg-indigo-600 text-white rounded-[2.5rem] font-black text-xl shadow-xl hover:bg-indigo-700 active:scale-95 transition-all group"
              >
                <UserPlus size={28} className="group-hover:scale-110 transition-transform" />
                New Registration
              </button>

              <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-100 overflow-hidden flex flex-col">
                <div className="p-6 border-b border-slate-50 bg-slate-50/50">
                  <h4 className="font-black text-xs uppercase tracking-[0.2em] text-slate-400">Registered Guests ({members.length})</h4>
                </div>
                <div className="max-h-[400px] overflow-y-auto px-4 py-2 space-y-2">
                  {members.map((m) => (
                    <button 
                      key={`member-item-${m.id}`} 
                      onClick={() => setSelectedTicketId(m.id)} 
                      className="w-full flex items-center justify-between p-5 bg-white border border-slate-100 rounded-2xl hover:border-indigo-500 hover:shadow-md transition-all group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center text-[10px] font-black text-slate-400 group-hover:bg-indigo-50 group-hover:text-indigo-600">
                          {m.number}
                        </div>
                        <span className="font-bold text-slate-800 text-lg">{m.name}</span>
                      </div>
                      <ChevronRight className="text-slate-200 group-hover:text-indigo-500 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="animate-in slide-in-from-right-8 duration-500">
            <button onClick={() => setSelectedTicketId(null)} className="mb-6 text-slate-400 font-bold flex items-center gap-1 group">
              <ChevronRight className="rotate-180 group-hover:-translate-x-1 transition-transform" /> Exit Dashboard
            </button>

            <div className="flex justify-between items-center mb-8 px-4 relative">
              <div className="absolute h-1 bg-slate-200 left-12 right-12 top-5 -z-10" />
              <div className="absolute h-1 bg-indigo-500 left-12 top-5 -z-10 transition-all duration-700" style={{ width: `${(getStatusStep(activeTicket)-1) * 50}%` }} />
              {[1, 2, 3].map(step => (
                <div key={`step-${step}`} className="flex flex-col items-center gap-2">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-sm border-4 transition-all ${
                    getStatusStep(activeTicket) >= step ? 'bg-indigo-600 border-indigo-200 text-white' : 'bg-white border-slate-200 text-slate-300'
                  }`}>
                    {getStatusStep(activeTicket) > step ? <CheckCircle2 size={18}/> : step}
                  </div>
                  <span className={`text-[10px] font-black uppercase tracking-widest ${getStatusStep(activeTicket) >= step ? 'text-indigo-600' : 'text-slate-300'}`}>
                    {step === 1 ? 'Register' : step === 2 ? 'Payment' : 'Ticket'}
                  </span>
                </div>
              ))}
            </div>
            
            <div className="bg-white rounded-[3rem] shadow-2xl overflow-hidden border border-slate-100 relative">
              <div className="bg-slate-900 p-8 text-white text-center">
                <h2 className="text-2xl font-black uppercase tracking-tight">{eventDetails.title}</h2>
                <div className="mt-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">{eventDetails.date}</div>
              </div>
              
              <div className="p-8 space-y-8 relative">
                <div className="text-center">
                  <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest mb-1">Pass Holder</p>
                  <h3 className="text-4xl font-black text-slate-900 tracking-tight leading-none">{activeTicket.name}</h3>
                  <div className="mt-3 inline-block bg-indigo-600 text-white font-mono text-sm px-4 py-1.5 rounded-full font-bold uppercase">
                    {eventDetails.prefix}{activeTicket.number}
                  </div>
                </div>

                {activeTicket.slipStatus === 'verified' ? (
                  <div className="space-y-6">
                    <div className="bg-emerald-50 p-5 rounded-[2rem] border-2 border-emerald-100 flex items-center gap-4 text-emerald-800">
                      <div className="w-12 h-12 bg-emerald-500 rounded-2xl flex items-center justify-center text-white shrink-0"><CheckCircle size={24} /></div>
                      <div>
                        <p className="font-black uppercase text-xs tracking-widest">Access Granted</p>
                        <p className="text-sm font-medium">Your digital ticket is now active!</p>
                      </div>
                    </div>
                    <div className="bg-slate-50 p-8 rounded-[2.5rem] flex flex-col items-center border border-slate-100">
                      <div className="bg-white p-4 rounded-3xl shadow-xl border border-slate-100 mb-6">
                        <svg className="w-40 h-40" viewBox="0 0 100 100"><rect width="100" height="100" fill="white" /><path d="M10 10h20v20h-20zM70 10h20v20h-20zM10 70h20v20h-20zM40 40h20v20h-20zM10 40h10v10h-10zM40 10h10v10h-10zM70 40h10v10h-10zM40 70h10v10h-10z" fill="black" /></svg>
                      </div>
                      <button onClick={() => window.print()} className="w-full py-5 bg-indigo-600 text-white rounded-2xl font-black flex items-center justify-center gap-3 shadow-xl hover:bg-indigo-700">
                        <Download className="w-6 h-6" /> SAVE DIGITAL TICKET
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {activeTicket.slipStatus === 'rejected' && (
                      <div className="bg-red-50 p-5 rounded-[2rem] border-2 border-red-100 flex items-center gap-4 text-red-800 animate-in fade-in">
                        <div className="w-12 h-12 bg-red-500 rounded-2xl flex items-center justify-center text-white shrink-0"><XCircle size={24} /></div>
                        <div>
                          <p className="font-black uppercase text-xs tracking-widest">Payment Rejected</p>
                          <p className="text-sm font-medium">Please upload a clearer proof of payment.</p>
                        </div>
                      </div>
                    )}

                    <div className={`p-5 rounded-[2rem] flex gap-4 border ${activeTicket.slipStatus === 'submitted' ? 'bg-amber-50 text-amber-800 border-amber-100' : 'bg-slate-50 text-slate-600'}`}>
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${activeTicket.slipStatus === 'submitted' ? 'bg-amber-400' : 'bg-slate-200'} text-white`}><CreditCard size={24} /></div>
                      <div>
                        <p className="font-black uppercase text-xs tracking-widest">{activeTicket.slipStatus === 'submitted' ? 'Awaiting Verification' : 'Final Step: Payment'}</p>
                        <p className="text-sm font-medium leading-snug mt-1 opacity-80">{activeTicket.slipStatus === 'submitted' ? "Our team is verifying your payment slip." : "Please upload your transfer receipt below."}</p>
                      </div>
                    </div>

                    {activeTicket.slipStatus !== 'submitted' && (
                      <div className="relative group">
                        <input type="file" accept="image/*,.pdf" className="hidden" id="slip-upload" onChange={(e) => handleFileUpload(e, activeTicket.id)} />
                        <label htmlFor="slip-upload" className="flex flex-col items-center justify-center w-full p-10 border-4 border-dashed border-slate-100 rounded-[2.5rem] cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/30 transition-all">
                          <Upload className="w-8 h-8 text-indigo-500 mb-4" />
                          <span className="font-black text-slate-800 uppercase tracking-widest text-sm">Upload Slip Photo</span>
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {isRegistering && (
           <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xl animate-in fade-in duration-300">
           <div className="bg-white w-full max-w-sm rounded-[3rem] p-10 shadow-2xl animate-in zoom-in-95 text-center">
             <div className="w-20 h-20 bg-indigo-100 rounded-3xl flex items-center justify-center text-indigo-600 mb-6 mx-auto"><UserPlus size={40} /></div>
             <h3 className="text-2xl font-black text-slate-900 mb-2">Guest Registration</h3>
             <form onSubmit={handleRegister} className="space-y-6">
               <div className="space-y-1">
                 <label className="text-[10px] font-black uppercase text-slate-400 ml-4 tracking-widest text-left block">Full Name</label>
                 <input autoFocus type="text" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl outline-none focus:border-indigo-500 focus:bg-white font-bold text-lg" value={registerName} onChange={(e) => setRegisterName(e.target.value)}/>
               </div>
               <div className="flex flex-col gap-3">
                 <button type="submit" className="w-full py-5 bg-indigo-600 text-white rounded-2xl font-black shadow-xl hover:bg-indigo-700">CONTINUE</button>
                 <button type="button" onClick={() => setIsRegistering(false)} className="w-full py-4 bg-slate-100 text-slate-600 rounded-2xl font-black text-sm uppercase">Cancel</button>
               </div>
             </form>
           </div>
         </div>
        )}
      </div>
    );
  };

  const AdminPanel = () => (
    <div className="max-w-6xl mx-auto px-4 py-8 no-print animate-in fade-in">
      <div className="flex flex-col md:flex-row gap-8">
        <div className="w-full md:w-64 space-y-2">
          {['dashboard', 'slips', 'checkin', 'tools'].map(tab => (
            <button key={tab} onClick={() => setAdminTab(tab)} className={`w-full flex items-center gap-3 px-6 py-4 rounded-2xl font-bold transition-all capitalize ${adminTab === tab ? 'bg-indigo-600 text-white shadow-xl' : 'text-slate-500 hover:bg-white'}`}>
              {tab === 'dashboard' ? <LayoutDashboard size={20} /> : tab === 'slips' ? <FileText size={20} /> : tab === 'checkin' ? <ShieldCheck size={20} /> : <Zap size={20} />}
              {tab}
            </button>
          ))}
          <button onClick={() => { setIsAdminAuthenticated(false); setView('member'); }} className="w-full flex items-center gap-3 px-6 py-4 rounded-2xl font-bold text-red-500 hover:bg-red-50 transition-all mt-8"><Lock size={20} /> Lock Session</button>
        </div>

        <div className="flex-1 space-y-6">
          {adminTab === 'dashboard' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm"><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Guests</p><p className="text-5xl font-black text-slate-900 mt-2">{members.length}</p></div>
              <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm"><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Verified</p><p className="text-5xl font-black text-emerald-500 mt-2">{members.filter(m => m.slipStatus === 'verified').length}</p></div>
              <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm"><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Attendance</p><p className="text-5xl font-black text-indigo-600 mt-2">{members.filter(m => m.status === 'used').length}</p></div>
            </div>
          )}

          {adminTab === 'tools' && (
            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
              <div className="bg-white p-10 rounded-[3rem] border border-indigo-50 shadow-sm">
                <div className="flex items-center gap-3 mb-8"><Layers size={24} className="text-indigo-600" /><h3 className="text-2xl font-black">Bulk Generation</h3></div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
                  <div className="space-y-2"><label className="text-[10px] font-black uppercase text-slate-400 ml-4">Qty</label><input type="number" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl outline-none font-bold" value={bulkCount} onChange={(e) => setBulkCount(parseInt(e.target.value))} /></div>
                  <div className="space-y-2"><label className="text-[10px] font-black uppercase text-slate-400 ml-4">Start #</label><input type="number" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl outline-none font-bold" value={bulkStartNum} onChange={(e) => setBulkStartNum(parseInt(e.target.value))} /></div>
                  <div className="space-y-2"><label className="text-[10px] font-black uppercase text-slate-400 ml-4">Base Name</label><input type="text" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl outline-none font-bold" value={bulkPrefix} onChange={(e) => setBulkPrefix(e.target.value)} /></div>
                </div>
                <button onClick={handleBulkGenerate} disabled={isLoading} className="w-full py-5 bg-slate-900 text-white rounded-2xl font-black text-lg shadow-xl flex items-center justify-center gap-3 hover:bg-slate-800">{isLoading ? 'Processing...' : 'Generate Tickets'}</button>
              </div>

              <div className="bg-white p-10 rounded-[3rem] border border-slate-100 shadow-sm">
                <h3 className="text-xl font-black mb-6 flex items-center gap-2"><Key className="w-6 h-6 text-indigo-500" /> Security Settings</h3>
                <div className="flex gap-2">
                  <input type="text" placeholder="New Password" className="flex-1 px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl outline-none focus:border-indigo-500 font-bold" onChange={(e) => setPasswordInput(e.target.value)}/>
                  <button onClick={() => updateSetting('adminPass', passwordInput)} className="px-8 py-4 bg-indigo-600 text-white rounded-2xl font-black">Update Key</button>
                </div>
              </div>

              <div className="bg-white p-10 rounded-[3rem] border border-slate-100 shadow-sm flex justify-between items-center">
                <div><h3 className="text-xl font-black mb-1">Batch Print</h3><p className="text-slate-400 text-sm">Download all tickets for physical printing</p></div>
                <button onClick={() => window.print()} className="px-10 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black flex items-center gap-2 hover:bg-slate-200"><Printer size={18} /> Print All ({members.length})</button>
              </div>
            </div>
          )}

          {adminTab === 'slips' && (
            <div className="space-y-4">
              <h2 className="text-2xl font-black text-slate-900 mb-6">Review Queue</h2>
              {members.filter(m => m.slipStatus === 'submitted').map(m => (
                <div key={`slip-${m.id}`} className="bg-white p-6 rounded-[2rem] border border-slate-100 flex items-center justify-between shadow-sm hover:border-indigo-200 transition-all">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 shadow-sm">{m.slipType?.includes('pdf') ? <FileText size={24}/> : <ImageIcon size={24}/>}</div>
                    <div><h4 className="font-black text-xl text-slate-900 leading-none">{m.name}</h4><button onClick={() => setPreviewSlipId(m.id)} className="text-xs text-indigo-600 font-black mt-2 flex items-center gap-1 uppercase tracking-widest bg-indigo-50 px-3 py-1 rounded-full"><Eye size={12} /> View Proof</button></div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => verifySlip(m.id, false)} className="p-4 bg-red-50 text-red-500 rounded-2xl hover:bg-red-500 hover:text-white transition-all"><XCircle /></button>
                    <button onClick={() => verifySlip(m.id, true)} className="p-4 bg-emerald-50 text-emerald-600 rounded-2xl hover:bg-emerald-600 hover:text-white transition-all"><CheckCircle /></button>
                  </div>
                </div>
              ))}
              {members.filter(m => m.slipStatus === 'submitted').length === 0 && <div className="py-20 text-center text-slate-300 font-bold bg-white rounded-[2.5rem] border-2 border-dashed border-slate-100">Queue empty!</div>}
            </div>
          )}

          {adminTab === 'checkin' && (
             <div className="bg-white rounded-[2.5rem] border border-slate-100 overflow-hidden">
               {members.map(m => (
                 <div key={`checkin-${m.id}`} className="flex items-center justify-between p-6 border-b border-slate-50 last:border-0 hover:bg-slate-50 transition-colors">
                    <div className="flex flex-col"><span className="font-black text-slate-800 text-lg">{m.name}</span><span className="text-[10px] font-mono text-slate-400">{m.number}</span></div>
                    <button onClick={() => updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'tickets', m.id), { status: m.status === 'used' ? 'pending' : 'used' })} className={`px-6 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest transition-all ${m.status === 'used' ? 'bg-slate-100 text-slate-400' : 'bg-indigo-600 text-white shadow-lg'}`}>{m.status === 'used' ? 'Checked' : 'Check-In'}</button>
                 </div>
               ))}
             </div>
          )}
        </div>
      </div>

      {previewSlipId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-xl animate-in fade-in">
          <div className="bg-white w-full max-w-2xl rounded-[3.5rem] p-10 relative shadow-2xl overflow-hidden animate-in zoom-in-95">
            {(() => {
              const previewSlip = members.find(m => m.id === previewSlipId);
              if (!previewSlip) return null;
              return (
                <React.Fragment>
                  <button onClick={() => setPreviewSlipId(null)} className="absolute top-8 right-8 p-2 bg-slate-100 rounded-full text-slate-500 hover:bg-slate-200"><XCircle /></button>
                  <h3 className="text-3xl font-black mb-8 pr-12 leading-tight">Proof for: <span className="text-indigo-600">{previewSlip.name}</span></h3>
                  <div className="bg-slate-50 rounded-[2rem] overflow-hidden flex items-center justify-center min-h-[40vh] max-h-[60vh] border border-slate-100">
                    {previewSlip.slipType?.includes('pdf') ? <iframe src={previewSlip.slipData} className="w-full h-[60vh]" title="Slip PDF" /> : <img src={previewSlip.slipData} alt="Proof" className="max-w-full max-h-full object-contain" />}
                  </div>
                  <div className="mt-8 flex gap-4">
                    <button onClick={() => { verifySlip(previewSlip.id, false); setPreviewSlipId(null); }} className="flex-1 py-5 bg-red-50 text-red-600 rounded-[1.5rem] font-black uppercase tracking-widest hover:bg-red-100">Reject</button>
                    <button onClick={() => { verifySlip(previewSlip.id, true); setPreviewSlipId(null); }} className="flex-1 py-5 bg-emerald-600 text-white rounded-[1.5rem] font-black uppercase tracking-widest shadow-xl hover:bg-emerald-700">Approve</button>
                  </div>
                </React.Fragment>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#fcfdfe] text-slate-900">
      <nav className="bg-white/80 backdrop-blur-md border-b border-slate-100 h-20 px-6 flex items-center justify-between sticky top-0 z-40 no-print">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-indigo-600 rounded-xl shadow-lg"><PartyPopper className="w-6 h-6 text-white" /></div>
          <span className="font-black text-xl tracking-tighter">PARTY<span className="text-indigo-600">HUB</span></span>
        </div>
        <div className="flex bg-slate-100 p-1.5 rounded-[1.2rem]">
          <button onClick={() => switchView('member')} className={`px-6 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${view === 'member' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>Members</button>
          <button onClick={() => switchView('admin')} className={`px-6 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${view === 'admin' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>{isAdminAuthenticated ? 'Admin Panel' : 'Admin Login'}</button>
        </div>
      </nav>

      {view === 'member' ? <MemberPortal /> : <AdminPanel />}

      {showPasswordPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xl animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-[3rem] p-10 shadow-2xl text-center animate-in zoom-in-95">
            <div className="w-20 h-20 bg-indigo-600 rounded-3xl flex items-center justify-center text-white mb-6 mx-auto shadow-xl"><Lock size={40} /></div>
            <h3 className="text-2xl font-black text-slate-900 mb-2">Admin Security</h3>
            <p className="text-slate-500 text-sm mb-8 leading-relaxed">Enter the party key to access tools.</p>
            <form onSubmit={handleAdminAuth} className="space-y-6">
              <input autoFocus type="password" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl outline-none focus:border-indigo-500 font-bold text-center text-xl" value={passwordInput} onChange={(e) => setPasswordInput(e.target.value)}/>
              <div className="flex flex-col gap-3">
                <button type="submit" className="w-full py-5 bg-indigo-600 text-white rounded-2xl font-black shadow-xl hover:bg-indigo-700">VERIFY</button>
                <button type="button" onClick={() => setShowPasswordPrompt(false)} className="w-full py-4 bg-slate-100 text-slate-600 rounded-2xl font-black text-sm">Go Back</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {notification && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-10 py-5 rounded-[2rem] shadow-2xl flex items-center gap-3 animate-in slide-in-from-bottom-6 border border-white/10">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          <span className="font-bold tracking-tight text-center">{notification}</span>
        </div>
      )}

      {/* Bulk Print Template (Hidden) */}
      <div className="hidden print:block bg-white p-0">
        <div className="flex flex-wrap gap-8 justify-center p-8">
          {(view === 'admin' ? members : (activeTicket ? [activeTicket] : [])).map((ticket, idx) => (
            <div key={`print-${ticket?.id || idx}`} className="w-[350px] p-8 border-[10px] border-slate-900 rounded-[4rem] text-center relative overflow-hidden bg-white mb-8 break-inside-avoid shadow-none">
                <div className="absolute top-0 left-0 w-full h-1 bg-indigo-600" />
                <h1 className="text-2xl font-black uppercase mb-1 tracking-tighter leading-tight">{eventDetails.title}</h1>
                <div className="flex items-center justify-center gap-2 text-slate-400 font-bold uppercase tracking-widest text-[8px] mb-8"><Calendar size={10}/> {eventDetails.date}</div>
                <p className="text-[8px] font-black text-slate-300 uppercase tracking-[0.3em] mb-2">Entry Pass</p>
                <div className="relative inline-block px-6 py-4"><div className="absolute inset-0 border-2 border-indigo-100 rounded-[2rem] -rotate-1" /><h2 className="text-3xl font-black text-slate-900 leading-none relative">{ticket?.name}</h2></div>
                <div className="flex justify-center my-8"><svg className="w-32 h-32" viewBox="0 0 100 100"><rect width="100" height="100" fill="white" /><path d="M10 10h20v20h-20zM70 10h20v20h-20zM10 70h20v20h-20zM40 40h20v20h-20zM10 40h10v10h-10zM40 10h10v10h-10zM70 40h10v10h-10zM40 70h10v10h-10z" fill="black" /></svg></div>
                <div className="bg-indigo-600 text-white px-8 py-3 rounded-[1.2rem] inline-block shadow-none"><span className="text-xl font-black font-mono">{eventDetails.prefix}{ticket?.number}</span></div>
            </div>
          ))}
        </div>
      </div>

      <style>{`
        @media print {
          body * { visibility: hidden; background: white !important; }
          .print\\:block, .print\\:block * { visibility: visible; }
          .print\\:block { position: absolute; left: 0; top: 0; width: 100%; display: block !important; background: white !important; }
          @page { margin: 0; size: auto; }
          .no-print { display: none !important; }
        }
      `}</style>
    </div>
  );
};

export default App;
const LayoutDashboard = (props) => <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>;