/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, FormEvent, ChangeEvent } from 'react';
import { 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  serverTimestamp,
  deleteDoc,
  doc,
  Timestamp,
  getDocFromServer
} from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Leaf, 
  Plus, 
  ExternalLink, 
  Trash2, 
  LogIn, 
  LogOut, 
  Loader2,
  X,
  Upload,
  Link as LinkIcon
} from 'lucide-react';
import { auth, db, loginWithGoogle, logout } from './lib/firebase';
import imageCompression from 'browser-image-compression';

// --- Types & Error Handling ---

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface Poster {
  id: string;
  imageUrl: string;
  destinationUrl: string;
  title: string;
  description: string;
  category: 'Movie' | 'TV Show' | 'Web Series';
  createdAt: Timestamp;
  userId: string;
}

// --- Components ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [posters, setPosters] = useState<Poster[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewingPoster, setViewingPoster] = useState<Poster | null>(null);
  const [newPoster, setNewPoster] = useState({
    title: '',
    description: '',
    imageUrl: '',
    destinationUrl: '',
    category: 'Movie' as 'Movie' | 'TV Show' | 'Web Series'
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState<number | null>(null);

  // Helper to handle file selection
  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check if file is an image
    if (!file.type.startsWith('image/')) {
      alert("Please select a valid image file.");
      return;
    }

    setCompressionProgress(0);

    try {
      const options = {
        maxSizeMB: 0.7, // Target ~700KB to stay safe in Firestore 1MB limit after Base64 overhead
        maxWidthOrHeight: 1920,
        useWebWorker: true,
        onProgress: (progress: number) => setCompressionProgress(progress),
      };

      const compressedFile = await imageCompression(file, options);
      
      const reader = new FileReader();
      reader.onloadend = () => {
        setNewPoster(prev => ({ ...prev, imageUrl: reader.result as string }));
        setCompressionProgress(null);
      };
      reader.readAsDataURL(compressedFile);
    } catch (error) {
      console.error("Compression failed:", error);
      alert("Failed to process image. Try a different one.");
      setCompressionProgress(null);
    }
  };

  // Test Connection
  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    }
    testConnection();
  }, []);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setUser(user);
    });

    const postersQuery = query(collection(db, 'posters'), orderBy('createdAt', 'desc'));
    const unsubscribePosters = onSnapshot(postersQuery, (snapshot) => {
      const postersData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Poster[];
      setPosters(postersData);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'posters');
    });

    return () => {
      unsubscribeAuth();
      unsubscribePosters();
    };
  }, []);

  const handleAddPoster = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsSubmitting(true);

    try {
      await addDoc(collection(db, 'posters'), {
        ...newPoster,
        userId: user.uid,
        createdAt: serverTimestamp()
      });
      setNewPoster({ title: '', description: '', imageUrl: '', destinationUrl: '', category: 'Movie' });
      setIsModalOpen(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'posters');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeletePoster = async (id: string) => {
    if (!confirm('Are you sure you want to delete this poster?')) return;
    try {
      await deleteDoc(doc(db, 'posters', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `posters/${id}`);
    }
  };

  return (
    <div className="min-h-screen bg-sage-50 text-forest-950 font-sans selection:bg-forest-600/20">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-sage-100 h-20 flex items-center">
        <div className="max-w-7xl mx-auto px-10 w-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-forest-700 rounded-lg flex items-center justify-center">
              <Leaf className="text-white w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight uppercase">Leaf Prime</h1>
              <p className="text-[10px] text-sage-500 font-bold tracking-[0.2em] uppercase">Powered by SV.starter</p>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center gap-2 text-[10px] font-bold text-forest-600 uppercase tracking-wider">
              <div className="w-2 h-2 rounded-full bg-forest-600 shadow-[0_0_8px_theme(colors.forest.600)] anim-pulse"></div>
              <span>Database Active</span>
            </div>
            {user ? (
              <>
                <button 
                  onClick={() => setIsModalOpen(true)}
                  className="px-5 py-2 bg-forest-800 text-white text-xs font-bold rounded hover:bg-forest-950 transition-colors uppercase tracking-widest shadow-sm"
                >
                  Upload Poster
                </button>
                <div className="h-8 w-px bg-sage-100 mx-1" />
                <button 
                  onClick={logout}
                  className="p-2 text-sage-400 hover:text-forest-800 transition-colors"
                  title="Logout"
                >
                  <LogOut className="w-5 h-5" />
                </button>
                {user.photoURL && (
                   <img 
                   src={user.photoURL} 
                   className="w-10 h-10 rounded-lg border border-sage-200 shadow-sm"
                   alt={user.displayName || 'User'}
                 />
                )}
              </>
            ) : (
              <button 
                onClick={loginWithGoogle}
                className="px-6 py-2.5 bg-forest-700 text-white rounded text-xs font-bold uppercase tracking-widest hover:bg-forest-800 transition-all shadow-md shadow-forest-800/10"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-10 py-20 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="mb-4 inline-flex items-center gap-2 px-3 py-1 bg-white border border-sage-200 rounded text-[10px] font-black text-forest-700 uppercase tracking-[0.2em]">
            Curated Visual Archive
          </div>
          <h2 className="text-5xl md:text-7xl font-black tracking-tighter mb-8 text-forest-800 uppercase leading-[0.9]">
            Poster Intel.<br/>
            <span className="text-sage-400">Direct File Access.</span>
          </h2>
          <p className="text-sm font-medium text-sage-500 max-w-xl mx-auto leading-loose uppercase tracking-wide">
            Leaf Prime is your elite visual database for cataloging high-fidelity posters and mapping them to direct download protocols. Secure, minimalist, and powerful.
          </p>
        </motion.div>
      </section>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-10 pb-24">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <Loader2 className="w-8 h-8 text-forest-700 animate-spin" />
            <p className="text-[10px] text-sage-400 font-black uppercase tracking-widest">Syncing with Mainframe...</p>
          </div>
        ) : posters.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <AnimatePresence mode="popLayout">
              {posters.map((poster) => (
                <motion.article
                  key={poster.id}
                  layout
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  className="group relative bg-white rounded-xl overflow-hidden border border-sage-200 shadow-sm hover:shadow-xl hover:border-forest-600/30 transition-all duration-500 flex flex-col cursor-pointer"
                  onClick={() => setViewingPoster(poster)}
                >
                  <div className="aspect-[4/5] overflow-hidden bg-sage-50 relative border-b border-sage-100">
                    <img 
                      src={poster.imageUrl} 
                      alt={poster.title}
                      className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-700 group-hover:scale-105"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-forest-950/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    
                    {user?.uid === poster.userId && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeletePoster(poster.id);
                        }}
                        className="absolute top-4 right-4 p-2 bg-white/90 backdrop-blur rounded text-forest-950 opacity-0 group-hover:opacity-100 hover:bg-red-500 hover:text-white transition-all z-10 shadow-sm"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <div className="absolute bottom-4 left-4 z-10">
                      <div className="px-2 py-1 bg-forest-950 text-white text-[8px] font-mono tracking-widest opacity-0 group-hover:opacity-100 transition-opacity uppercase">
                        ENTRY_ID: {poster.id.substring(0, 8).toUpperCase()}
                      </div>
                    </div>
                  </div>

                  <div className="p-6 flex-1 flex flex-col">
                    <div className="mb-4">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-sm font-black text-forest-800 uppercase tracking-tight group-hover:text-forest-600 transition-colors">
                          {poster.title}
                        </h3>
                        <span className="px-2 py-0.5 bg-forest-100 text-forest-700 text-[8px] font-black uppercase tracking-widest rounded">
                          {poster.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-sage-500 uppercase tracking-wide line-clamp-2 leading-relaxed font-bold">
                        {poster.description}
                      </p>
                    </div>
                    <div className="mt-auto pt-4 border-t border-sage-100 flex items-center justify-between">
                      <div className="inline-flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-forest-800 hover:text-forest-600 transition-colors">
                        Access Protocol
                        <ExternalLink className="w-2.5 h-2.5" />
                      </div>
                      <span className="text-[8px] font-mono text-sage-400">PRIME_V1</span>
                    </div>
                  </div>
                </motion.article>
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <div className="text-center py-32 bg-white border border-sage-200 rounded-xl border-dashed">
            <Leaf className="w-12 h-12 text-sage-100 mx-auto mb-4" />
            <p className="text-[10px] text-sage-400 font-bold uppercase tracking-widest">No visual assets detected in this sector. Initialize an upload to begin.</p>
          </div>
        )}
      </main>

      {/* Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-forest-950/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.98, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 10 }}
              className="relative w-full max-w-lg bg-white rounded-xl shadow-2xl overflow-hidden border border-sage-100"
            >
              <div className="p-6 flex items-center justify-between border-b border-sage-100 bg-sage-50/20">
                <div>
                  <h2 className="text-xs font-black uppercase tracking-[0.2em] text-forest-800">Initialize Asset</h2>
                  <p className="text-[8px] text-sage-400 uppercase font-bold">New Entry Protocol</p>
                </div>
                <button 
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 hover:bg-sage-100 rounded-full transition-colors"
                >
                  <X className="w-4 h-4 text-sage-400" />
                </button>
              </div>

              <form onSubmit={handleAddPoster} className="p-8 space-y-6">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-forest-600 uppercase tracking-widest">Asset Name</label>
                  <input 
                    required
                    type="text"
                    placeholder="ALPHA_PRIME"
                    className="w-full px-4 py-3 bg-sage-50/30 rounded border border-sage-100 focus:outline-none focus:ring-1 focus:ring-forest-600 focus:border-forest-600 transition-all font-bold text-xs uppercase"
                    value={newPoster.title}
                    onChange={(e) => setNewPoster({...newPoster, title: e.target.value})}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-forest-600 uppercase tracking-widest">Asset Context</label>
                  <textarea 
                    placeholder="DEFINING STRUCTURAL PARAMETERS..."
                    className="w-full px-4 py-3 bg-sage-50/30 rounded border border-sage-100 focus:outline-none focus:ring-1 focus:ring-forest-600 focus:border-forest-600 transition-all min-h-[80px] resize-none font-bold text-xs uppercase"
                    value={newPoster.description}
                    onChange={(e) => setNewPoster({...newPoster, description: e.target.value})}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-forest-600 uppercase tracking-widest">Asset Category</label>
                  <div className="grid grid-cols-3 gap-2">
                    {['Movie', 'TV Show', 'Web Series'].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNewPoster({ ...newPoster, category: cat as any })}
                        className={`py-2 text-[8px] font-black uppercase tracking-widest rounded border transition-all ${
                          newPoster.category === cat
                            ? 'bg-forest-800 text-white border-forest-800'
                            : 'bg-white text-sage-400 border-sage-100 hover:border-sage-200 text-sage-600'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-forest-600 uppercase tracking-widest flex items-center gap-2">
                      <Upload className="w-2.5 h-2.5" /> Poster File
                    </label>
                    <div className="relative group">
                      <input 
                        required
                        type="file"
                        accept="image/png, image/jpeg, image/webp"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        onChange={handleFileChange}
                      />
                      <div className={`w-full px-4 py-3 rounded border border-dashed transition-all flex items-center justify-center gap-2 ${newPoster.imageUrl ? 'bg-forest-50 border-forest-600' : 'bg-sage-50/30 border-sage-200'} relative overflow-hidden`}>
                        {compressionProgress !== null && (
                          <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-20 flex flex-col items-center justify-center gap-2">
                            <div className="w-24 h-1 bg-sage-100 rounded-full overflow-hidden">
                              <motion.div 
                                className="h-full bg-forest-600"
                                initial={{ width: 0 }}
                                animate={{ width: `${compressionProgress}%` }}
                              />
                            </div>
                            <span className="text-[7px] font-black text-forest-700 uppercase tracking-widest">Optimizing: {compressionProgress}%</span>
                          </div>
                        )}
                        {newPoster.imageUrl ? (
                          <div className="flex items-center gap-2 overflow-hidden">
                            <div className="w-6 h-6 rounded bg-forest-600 flex-shrink-0" style={{backgroundImage: `url(${newPoster.imageUrl})`, backgroundSize: 'cover'}} />
                            <span className="text-[8px] font-bold text-forest-700 truncate uppercase">Asset Ready</span>
                          </div>
                        ) : (
                          <span className="text-[8px] font-bold text-sage-400 uppercase tracking-widest">Select Image (Max 4MB)</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-forest-600 uppercase tracking-widest flex items-center gap-2">
                      <LinkIcon className="w-2.5 h-2.5" /> File URL
                    </label>
                    <input 
                      required
                      type="url"
                      placeholder="HTTPS://DESTINATION-LINK.COM"
                      className="w-full px-4 py-3 bg-sage-50/30 rounded border border-sage-100 focus:outline-none focus:ring-1 focus:ring-forest-600 focus:border-forest-600 transition-all text-[10px] font-mono"
                      value={newPoster.destinationUrl}
                      onChange={(e) => setNewPoster({...newPoster, destinationUrl: e.target.value})}
                    />
                  </div>
                </div>

                <button 
                  disabled={isSubmitting}
                  type="submit"
                  className="w-full py-4 bg-forest-800 text-white rounded text-xs font-black uppercase tracking-[0.3em] shadow-lg shadow-forest-800/20 hover:bg-forest-950 disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    'Finalize Upload'
                  )}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Detail Viewer */}
      <AnimatePresence>
        {viewingPoster && (
          <div className="fixed inset-0 z-50 flex flex-col bg-white">
            <header className="h-20 border-b border-sage-100 px-10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => setViewingPoster(null)}
                  className="p-2 hover:bg-sage-100 rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-tight">{viewingPoster.title}</h2>
                  <p className="text-[9px] text-sage-400 uppercase font-bold">Asset Observation Stream</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <a 
                  href={viewingPoster.destinationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-forest-800 text-white text-[10px] font-black uppercase tracking-widest rounded hover:bg-forest-950 transition-colors flex items-center gap-2"
                >
                  <ExternalLink className="w-3 h-3" />
                  Open External
                </a>
              </div>
            </header>
            
            <div className="flex-1 flex overflow-hidden">
              {/* Left: Poster Context */}
              <div className="w-80 border-r border-sage-100 p-10 hidden lg:flex flex-col gap-8 overflow-y-auto">
                <section>
                  <label className="text-[9px] font-black text-forest-600 uppercase tracking-[0.2em] mb-3 block">Poster Preview</label>
                  <div className="aspect-[4/5] rounded-xl overflow-hidden border border-sage-100 shadow-sm">
                    <img src={viewingPoster.imageUrl} className="w-full h-full object-cover" alt="Preview" />
                  </div>
                </section>
                
                <section>
                  <label className="text-[9px] font-black text-forest-600 uppercase tracking-[0.2em] mb-2 block">Database Metadata</label>
                  <div className="space-y-4">
                    <div>
                      <p className="text-[8px] text-sage-400 uppercase font-bold mb-1">Asset ID</p>
                      <p className="text-[10px] font-mono text-forest-950">{viewingPoster.id}</p>
                    </div>
                    <div>
                      <p className="text-[8px] text-sage-400 uppercase font-bold mb-1">Category</p>
                      <span className="px-2 py-0.5 bg-forest-100 text-forest-700 text-[9px] font-black uppercase tracking-widest rounded">
                        {viewingPoster.category}
                      </span>
                    </div>
                    <div>
                      <p className="text-[8px] text-sage-400 uppercase font-bold mb-1">Context</p>
                      <p className="text-xs font-bold leading-relaxed">{viewingPoster.description}</p>
                    </div>
                    <div>
                      <p className="text-[8px] text-sage-400 uppercase font-bold mb-1">Timestamp</p>
                      <p className="text-[10px] font-mono text-forest-950">{viewingPoster.createdAt?.toDate().toLocaleString()}</p>
                    </div>
                  </div>
                </section>
              </div>

              {/* Right: Asset Stream (Iframe) */}
              <div className="flex-1 bg-sage-50 relative">
                <iframe 
                  src={viewingPoster.destinationUrl} 
                  className="w-full h-full border-none"
                  title="Asset Destination"
                />
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer className="border-t border-sage-100 py-10 bg-white">
        <div className="max-w-7xl mx-auto px-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-6 h-6 bg-forest-700 rounded flex items-center justify-center">
              <Leaf className="text-white w-3.5 h-3.5" />
            </div>
            <p className="text-[10px] text-sage-400 font-black uppercase tracking-widest">© 2026 Leaf Prime // SV.Starter Edition</p>
          </div>
          <div className="flex gap-6">
            <div className="text-[10px] uppercase font-black text-sage-400">Storage: <span className="text-forest-950">Optimal</span></div>
            <div className="text-[10px] uppercase font-black text-sage-400">Region: <span className="text-forest-950">ASIA-SE1</span></div>
          </div>
        </div>
      </footer>
    </div>
  );
}
