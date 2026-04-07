import { useState, useEffect, useMemo, Fragment } from 'react';
import { 
  Plus, 
  Trash2, 
  Printer, 
  Users, 
  LayoutGrid, 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight,
  UserPlus,
  Building2,
  X,
  Edit2,
  FileText,
  Sparkles,
  Check,
  RotateCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  writeBatch
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { Professional, Sector, ScheduleEntry, Shift } from './types';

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const SHIFTS: Shift[] = ['Matutino', 'Vespertino'];
const COLORS = [
  'bg-blue-100 text-blue-800 border-blue-200',
  'bg-emerald-100 text-emerald-800 border-emerald-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-rose-100 text-rose-800 border-rose-200',
  'bg-indigo-100 text-indigo-800 border-indigo-200',
  'bg-violet-100 text-violet-800 border-violet-200',
  'bg-cyan-100 text-cyan-800 border-cyan-200',
  'bg-orange-100 text-orange-800 border-orange-200',
];

export default function App() {
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ type: 'prof' | 'sector'; id: string; name: string } | null>(null);
  const [pendingAction, setPendingAction] = useState<{ action: () => void; title: string } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [activeTab, setActiveTab] = useState<'escala' | 'cadastros' | 'relatorio'>('escala');
  const [isAddingEntry, setIsAddingEntry] = useState<{ date: string; sectorId: string } | null>(null);
  const [editingProfessional, setEditingProfessional] = useState<Professional | null>(null);
  const [editingSector, setEditingSector] = useState<Sector | null>(null);

  // Real-time Data Listeners (Firestore)
  useEffect(() => {
    const profsQuery = collection(db, 'professionals');
    const sectorsQuery = collection(db, 'sectors');
    const entriesQuery = collection(db, 'entries');

    const unsubProfs = onSnapshot(profsQuery, (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Professional));
      setProfessionals(list);
      setIsLoading(false);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'professionals'));

    const unsubSectors = onSnapshot(sectorsQuery, (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sector));
      setSectors(list);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'sectors'));

    const unsubEntries = onSnapshot(entriesQuery, (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ScheduleEntry));
      setEntries(list);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'entries'));

    return () => {
      unsubProfs();
      unsubSectors();
      unsubEntries();
    };
  }, []);

  const daysInMonth = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const date = new Date(year, month, 1);
    const days = [];
    while (date.getMonth() === month) {
      days.push(new Date(date));
      date.setDate(date.getDate() + 1);
    }
    return days;
  }, [currentDate]);

  const addProfessional = async (name: string, role: string, availableDays: number[] = [1,2,3,4,5], availableShifts: Shift[] = SHIFTS) => {
    try {
      const color = COLORS[professionals.length % COLORS.length];
      await addDoc(collection(db, 'professionals'), { name, role, color, availableDays, availableShifts });
      setNotification({ message: 'Profissional adicionado com sucesso!', type: 'success' });
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'professionals');
    }
  };

  const updateProfessional = async (id: string, updates: Partial<Professional>) => {
    try {
      await updateDoc(doc(db, 'professionals', id), updates as any);
      setEditingProfessional(null);
      setNotification({ message: 'Profissional atualizado com sucesso!', type: 'success' });
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `professionals/${id}`);
    }
  };

  const removeProfessional = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'professionals', id));
      // Clean up entries
      const entriesToRemove = entries.filter(e => e.professionalId === id);
      const batch = writeBatch(db);
      entriesToRemove.forEach(e => {
        batch.delete(doc(db, 'entries', e.id));
      });
      await batch.commit();
      setNotification({ message: 'Profissional removido com sucesso!', type: 'success' });
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `professionals/${id}`);
    }
  };

  const addSector = async (name: string) => {
    try {
      await addDoc(collection(db, 'sectors'), { name });
      setNotification({ message: 'Setor adicionado com sucesso!', type: 'success' });
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'sectors');
    }
  };

  const updateSector = async (id: string, name: string) => {
    try {
      await updateDoc(doc(db, 'sectors', id), { name });
      setEditingSector(null);
      setNotification({ message: 'Setor atualizado com sucesso!', type: 'success' });
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sectors/${id}`);
    }
  };

  const removeSector = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'sectors', id));
      // Clean up entries
      const entriesToRemove = entries.filter(e => e.sectorId === id);
      const batch = writeBatch(db);
      entriesToRemove.forEach(e => {
        batch.delete(doc(db, 'entries', e.id));
      });
      await batch.commit();
      setNotification({ message: 'Setor removido com sucesso!', type: 'success' });
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `sectors/${id}`);
    }
  };

  const addEntry = async (professionalId: string, sectorId: string, date: string, shift: Shift) => {
    setPendingAction({
      title: 'Confirmar Alteração',
      action: async () => {
        try {
          await addDoc(collection(db, 'entries'), { professionalId, sectorId, date, shift });
          setIsAddingEntry(null);
          setNotification({ message: 'Plantão adicionado com sucesso!', type: 'success' });
          setTimeout(() => setNotification(null), 3000);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'entries');
        }
      }
    });
  };

  const removeEntry = async (id: string) => {
    setPendingAction({
      title: 'Confirmar Exclusão',
      action: async () => {
        try {
          await deleteDoc(doc(db, 'entries', id));
          setNotification({ message: 'Plantão removido.', type: 'success' });
          setTimeout(() => setNotification(null), 1500);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `entries/${id}`);
        }
      }
    });
  };

  const generateAutomaticSchedule = async () => {
    if (professionals.length === 0 || sectors.length === 0) return;

    setPendingAction({
      title: 'Gerar Escala Automática',
      action: async () => {
        // 1. Clear current month entries first
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth() + 1;
        const monthStr = `${year}-${String(month).padStart(2, '0')}`;
        const entriesToRemove = entries.filter(e => e.date.startsWith(monthStr));
        
        const batch = writeBatch(db);
        entriesToRemove.forEach(entry => {
          batch.delete(doc(db, 'entries', entry.id));
        });
        await batch.commit();

        const newEntries: any[] = [];
        
        // Helper to get working day index since a reference date (2024-01-01 - Monday)
        const getWorkingDayIndex = (date: Date) => {
          const refDate = new Date(2024, 0, 1); // Monday
          const diffTime = date.getTime() - refDate.getTime();
          const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
          
          const fullWeeks = Math.floor(diffDays / 7);
          const remainingDays = diffDays % 7;
          
          let workingDays = fullWeeks * 5;
          for (let i = 0; i < remainingDays; i++) {
            const d = (refDate.getDay() + i) % 7;
            if (d >= 1 && d <= 5) workingDays++;
          }
          return workingDays;
        };

        // Sort sectors and professionals for deterministic rotation
        const sortedSectors = [...sectors].sort((a, b) => a.name.localeCompare(b.name));
        
        SHIFTS.forEach(shift => {
          // Professionals available for this shift
          const shiftProfs = professionals
            .filter(p => p.availableShifts?.includes(shift))
            .sort((a, b) => a.name.localeCompare(b.name));
          
          if (shiftProfs.length === 0) return;

          daysInMonth.forEach((day) => {
            const dayOfWeek = day.getDay();
            // Only Mon-Fri
            if (dayOfWeek < 1 || dayOfWeek > 5) return;

            const dateStr = formatDate(day);
            const dayIndex = getWorkingDayIndex(day);
            const blockIndex = Math.floor(dayIndex / 5); // 5 working days = 1 week block

            sortedSectors.forEach((sector, sectorIdx) => {
              // Deterministic rotation by block: (blockIndex + sectorIdx) % numProfs
              // This ensures professionals stay in the same sector for a full week (5 working days)
              const profIndex = (blockIndex + sectorIdx) % shiftProfs.length;
              const selectedProf = shiftProfs[profIndex];

              newEntries.push({
                professionalId: selectedProf.id,
                sectorId: sector.id,
                date: dateStr,
                shift: shift
              });
            });
          });
        });

        // Batch write for new entries
        const finalBatch = writeBatch(db);
        newEntries.forEach(entryData => {
          const newDocRef = doc(collection(db, 'entries'));
          finalBatch.set(newDocRef, entryData);
        });
        
        await finalBatch.commit();
        setNotification({ message: 'Escala gerada com sucesso!', type: 'success' });
        setTimeout(() => setNotification(null), 3000);
      }
    });
  };

  const clearMonthSchedule = () => {
    setPendingAction({
      title: 'Limpar Escala Mensal',
      action: () => setConfirmClear(true)
    });
  };

  const executeClearSchedule = async () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth() + 1;
    const monthStr = `${year}-${String(month).padStart(2, '0')}`;
    const monthName = currentDate.toLocaleString('pt-BR', { month: 'long' });

    // Use the latest state of entries
    const entriesToRemove = entries.filter(e => e.date && e.date.startsWith(monthStr));
    
    if (entriesToRemove.length === 0) {
      setNotification({ message: `Não há entradas para limpar em ${monthName}.`, type: 'error' });
      setTimeout(() => setNotification(null), 3000);
      return;
    }

    try {
      const batch = writeBatch(db);
      entriesToRemove.forEach(entry => {
        if (entry.id) {
          batch.delete(doc(db, 'entries', entry.id));
        }
      });
      await batch.commit();
      setNotification({ message: `Escala de ${monthName} limpa com sucesso.`, type: 'success' });
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'entries');
    }
  };

  const handlePrint = () => {
    console.log('Iniciando impressão...');
    window.print();
  };

  const formatDate = (date: Date) => date.toISOString().split('T')[0];

  const getEntriesForSlot = (date: string, sectorId: string) => {
    return entries.filter(e => e.date === date && e.sectorId === sectorId);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center">
        <div className="animate-pulse text-stone-400 font-medium">Carregando Escala...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 font-sans">
      {/* Navigation */}
      <nav className="no-print sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-stone-200 px-4 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2">
          <div className="bg-stone-900 text-white p-1.5 rounded-lg">
            <LayoutGrid size={20} />
          </div>
          <h1 className="text-xl font-bold tracking-tight uppercase">Escala de Supervisão de Enfermagem</h1>
        </div>
        
        <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl">
          <button 
            onClick={() => setActiveTab('escala')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${activeTab === 'escala' ? 'bg-white shadow-sm text-stone-900' : 'text-stone-500 hover:text-stone-700'}`}
          >
            Escala
          </button>
          <button 
            onClick={() => setActiveTab('cadastros')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${activeTab === 'cadastros' ? 'bg-white shadow-sm text-stone-900' : 'text-stone-500 hover:text-stone-700'}`}
          >
            Cadastros
          </button>
          <button 
            onClick={() => setActiveTab('relatorio')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${activeTab === 'relatorio' ? 'bg-white shadow-sm text-stone-900' : 'text-stone-500 hover:text-stone-700'}`}
          >
            Relatório
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:block text-[10px] text-stone-400 max-w-[120px] text-right leading-tight">
            Se o diálogo não abrir, tente em uma nova aba.
          </div>
          <button 
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-2 bg-stone-900 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-stone-800 transition-colors shadow-sm"
          >
            <Printer size={16} />
            Imprimir A4
          </button>
        </div>
      </nav>

      <main className="no-print max-w-[1600px] mx-auto p-4 md:p-8">
        <AnimatePresence mode="wait">
          {activeTab === 'escala' ? (
            <motion.div 
              key="escala"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Month Selector */}
              <div className="no-print flex items-center justify-between bg-white p-4 rounded-2xl border border-stone-200 shadow-sm">
                <div className="flex items-center gap-4">
                  <button 
                    onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))}
                    className="p-2 hover:bg-stone-100 rounded-full transition-colors"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <h2 className="text-lg font-semibold capitalize">
                    {currentDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })}
                  </h2>
                  <button 
                    onClick={generateAutomaticSchedule}
                    className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-emerald-700 transition-colors shadow-sm"
                  >
                    <Sparkles size={16} />
                    Gerar Automático
                  </button>
                  <button 
                    onClick={clearMonthSchedule}
                    className="flex items-center gap-2 bg-red-50 text-red-600 px-4 py-2 rounded-xl text-sm font-medium hover:bg-red-100 transition-colors border border-red-100"
                  >
                    <Trash2 size={16} />
                    Limpar Escala
                  </button>
                </div>
                <div className="text-sm text-stone-500 flex items-center gap-2">
                  <CalendarIcon size={16} />
                  {daysInMonth.length} dias no período
                </div>
              </div>

              {/* Schedule Grid */}
              <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden print:border-none print:shadow-none">
                <div className="overflow-x-auto print:overflow-visible">
                  <table className="w-full border-collapse text-[10px] print:text-[8px]">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200">
                        <th className="p-3 text-left font-semibold text-stone-500 border-r border-stone-200 sticky left-0 bg-stone-50 z-10 w-40">Setor / Dia</th>
                        {daysInMonth.map(day => (
                          <th key={day.getTime()} className={`p-1 text-center border-r border-stone-200 transition-all ${[0, 6].includes(day.getDay()) ? 'bg-stone-50 min-w-[20px] w-[20px] px-0' : 'min-w-[80px] p-2'}`}>
                            <div className={`font-bold ${[0, 6].includes(day.getDay()) ? 'text-stone-300 text-[9px]' : 'text-stone-900'}`}>{day.getDate()}</div>
                            <div className={`uppercase ${[0, 6].includes(day.getDay()) ? 'text-stone-300 text-[8px]' : 'text-stone-400 text-[10px]'}`}>
                              {[0, 6].includes(day.getDay()) ? day.toLocaleString('pt-BR', { weekday: 'narrow' }) : day.toLocaleString('pt-BR', { weekday: 'short' })}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sectors.length === 0 ? (
                        <tr>
                          <td colSpan={daysInMonth.length + 1} className="p-12 text-center text-stone-400 italic">
                            Nenhum setor cadastrado. Vá em "Cadastros" para começar.
                          </td>
                        </tr>
                      ) : (
                        sectors.map(sector => (
                          <tr key={sector.id} className="border-b border-stone-100 hover:bg-stone-50/50 transition-colors">
                            <td className="p-3 font-medium text-stone-700 border-r border-stone-200 sticky left-0 bg-white z-10 shadow-[2px_0_5px_rgba(0,0,0,0.02)]">
                              {sector.name}
                            </td>
                            {daysInMonth.map(day => {
                              const dateStr = formatDate(day);
                              const slotEntries = getEntriesForSlot(dateStr, sector.id);
                              return (
                                <td key={day.getTime()} className={`p-0.5 border-r border-stone-100 align-top group relative transition-all ${[0, 6].includes(day.getDay()) ? 'bg-stone-50/20 min-w-[20px] w-[20px]' : 'min-w-[80px] p-1'}`}>
                                  <div className="space-y-1 min-h-[40px]">
                                    {slotEntries.map(entry => {
                                      const prof = professionals.find(p => p.id === entry.professionalId);
                                      return (
                                        <div 
                                          key={entry.id} 
                                          className={`px-1 py-0.5 rounded border text-[9px] leading-tight flex flex-col group/item ${prof?.color || 'bg-stone-100'}`}
                                        >
                                          <div className="flex items-center justify-between">
                                            <span className="truncate font-medium">{[0, 6].includes(day.getDay()) ? prof?.name.charAt(0) : prof?.name}</span>
                                            <button 
                                              onClick={() => removeEntry(entry.id)}
                                              className="no-print opacity-0 group-hover/item:opacity-100 p-0.5 hover:text-red-600 transition-opacity"
                                            >
                                              <X size={7} />
                                            </button>
                                          </div>
                                          {!([0, 6].includes(day.getDay())) && <span className="text-[7px] opacity-60">{entry.shift}</span>}
                                        </div>
                                      );
                                    })}
                                    {!([0, 6].includes(day.getDay())) && (
                                      <button 
                                        onClick={() => setIsAddingEntry({ date: dateStr, sectorId: sector.id })}
                                        className="no-print w-full opacity-0 group-hover:opacity-100 flex items-center justify-center p-1 text-stone-400 hover:text-stone-900 hover:bg-stone-100 rounded transition-all"
                                      >
                                        <Plus size={12} />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          ) : activeTab === 'cadastros' ? (
            <motion.div 
              key="cadastros"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid md:grid-cols-2 gap-8"
            >
              {/* Professionals Management */}
              <div className="space-y-6">
                <div className="flex items-center gap-2 text-stone-900">
                  <Users size={20} />
                  <h2 className="text-xl font-bold">Profissionais</h2>
                </div>
                
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.target as HTMLFormElement;
                    const name = (form.elements.namedItem('name') as HTMLInputElement).value;
                    const role = (form.elements.namedItem('role') as HTMLInputElement).value;
                    
                    const availableDays: number[] = [];
                    for (let i = 0; i < 7; i++) {
                      if ((form.elements.namedItem(`day-${i}`) as HTMLInputElement).checked) {
                        availableDays.push(i);
                      }
                    }

                    const availableShifts: Shift[] = [];
                    SHIFTS.forEach(shift => {
                      if ((form.elements.namedItem(`shift-${shift}`) as HTMLInputElement).checked) {
                        availableShifts.push(shift);
                      }
                    });

                    if (name && role) {
                      addProfessional(name, role, availableDays, availableShifts);
                      form.reset();
                    }
                  }}
                  className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4"
                >
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Nome</label>
                      <input 
                        name="name"
                        required
                        placeholder="Ex: Dr. Silva"
                        className="w-full px-4 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Cargo</label>
                      <input 
                        name="role"
                        required
                        placeholder="Ex: Médico"
                        className="w-full px-4 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Dias Disponíveis</label>
                      <div className="grid grid-cols-7 gap-1">
                        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((day, i) => (
                          <label key={i} className="flex flex-col items-center gap-1 p-2 rounded-lg border border-stone-100 hover:bg-stone-50 cursor-pointer">
                            <span className="text-[10px] font-bold">{day}</span>
                            <input type="checkbox" name={`day-${i}`} defaultChecked={i !== 0 && i !== 6} className="rounded text-stone-900" />
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Turnos Disponíveis</label>
                      <div className="flex gap-4">
                        {SHIFTS.map(shift => (
                          <label key={shift} className="flex items-center gap-2 p-2 rounded-lg border border-stone-100 hover:bg-stone-50 cursor-pointer flex-1 justify-center">
                            <input type="checkbox" name={`shift-${shift}`} defaultChecked className="rounded text-stone-900" />
                            <span className="text-xs font-bold">{shift}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                  <button className="w-full flex items-center justify-center gap-2 bg-stone-900 text-white py-2.5 rounded-xl font-medium hover:bg-stone-800 transition-colors">
                    <UserPlus size={18} />
                    Adicionar Profissional
                  </button>
                </form>

                <div className="space-y-2">
                  {professionals.map(prof => (
                    <div key={prof.id} className="bg-white p-4 rounded-2xl border border-stone-200 flex items-center justify-between group">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${prof.color}`}>
                          {prof.name.charAt(0)}
                        </div>
                        <div>
                          <div className="font-semibold flex items-center gap-2">
                            {prof.name}
                            {(prof.availableShifts?.includes('Matutino') && prof.availableShifts?.includes('Vespertino')) && (
                              <span className="text-[9px] bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded-full border border-stone-200 font-bold">2 CONTRATOS</span>
                            )}
                          </div>
                          <div className="text-xs text-stone-500">{prof.role}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button 
                          onClick={() => setEditingProfessional(prof)}
                          className="p-2 text-stone-300 hover:text-stone-900 hover:bg-stone-50 rounded-lg transition-all"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button 
                          onClick={() => setConfirmDelete({ type: 'prof', id: prof.id, name: prof.name })}
                          className="p-2 text-stone-300 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sectors Management */}
              <div className="space-y-6">
                <div className="flex items-center gap-2 text-stone-900">
                  <Building2 size={20} />
                  <h2 className="text-xl font-bold">Setores</h2>
                </div>

                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.target as HTMLFormElement;
                    const name = (form.elements.namedItem('name') as HTMLInputElement).value;
                    if (name) {
                      addSector(name);
                      form.reset();
                    }
                  }}
                  className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4"
                >
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Nome do Setor</label>
                    <input 
                      name="name"
                      required
                      placeholder="Ex: Emergência"
                      className="w-full px-4 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                    />
                  </div>
                  <button className="w-full flex items-center justify-center gap-2 bg-stone-900 text-white py-2.5 rounded-xl font-medium hover:bg-stone-800 transition-colors">
                    <Plus size={18} />
                    Adicionar Setor
                  </button>
                </form>

                <div className="space-y-2">
                  {sectors.map(sector => (
                    <div key={sector.id} className="bg-white p-4 rounded-2xl border border-stone-200 flex items-center justify-between group">
                      <div className="font-semibold">{sector.name}</div>
                      <div className="flex items-center gap-1">
                        <button 
                          onClick={() => setEditingSector(sector)}
                          className="p-2 text-stone-300 hover:text-stone-900 hover:bg-stone-50 rounded-lg transition-all"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button 
                          onClick={() => setConfirmDelete({ type: 'sector', id: sector.id, name: sector.name })}
                          className="p-2 text-stone-300 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="relatorio"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              {/* Print Only Header */}
              <div className="print-only mb-6">
                <h1 className="text-2xl font-bold text-stone-900">Relatório de Escala - {currentDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })}</h1>
                <p className="text-stone-500 text-sm">Gerado em {new Date().toLocaleDateString('pt-BR')}</p>
              </div>

              <div className="flex items-center justify-between no-print">
                <div className="flex items-center gap-2 text-stone-900">
                  <FileText size={20} />
                  <h2 className="text-xl font-bold">Relatório Mensal</h2>
                </div>
                <button 
                  onClick={() => window.print()}
                  className="flex items-center gap-2 bg-stone-900 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-stone-800 transition-colors shadow-sm"
                >
                  <Printer size={16} />
                  Imprimir Relatório
                </button>
              </div>

              {(() => {
                const year = currentDate.getFullYear();
                const month = currentDate.getMonth() + 1;
                const monthStr = `${year}-${String(month).padStart(2, '0')}`;
                const monthEntries = entries.filter(e => e.date && e.date.startsWith(monthStr));
                const totalContracts = professionals.reduce((acc, p) => acc + ((p.availableShifts?.includes('Matutino') && p.availableShifts?.includes('Vespertino')) ? 2 : 1), 0);

                return (
                  <>
                    <div className="grid md:grid-cols-4 gap-6">
                      <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex flex-col items-center text-center">
                        <div className="bg-blue-50 p-3 rounded-full text-blue-600 mb-4">
                          <Users size={24} />
                        </div>
                        <div className="text-sm text-stone-500 font-medium mb-1">Profissionais</div>
                        <div className="text-3xl font-bold">{professionals.length}</div>
                      </div>
                      <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex flex-col items-center text-center">
                        <div className="bg-emerald-50 p-3 rounded-full text-emerald-600 mb-4">
                          <Building2 size={24} />
                        </div>
                        <div className="text-sm text-stone-500 font-medium mb-1">Setores</div>
                        <div className="text-3xl font-bold">{sectors.length}</div>
                      </div>
                      <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex flex-col items-center text-center">
                        <div className="bg-amber-50 p-3 rounded-full text-amber-600 mb-4">
                          <CalendarIcon size={24} />
                        </div>
                        <div className="text-sm text-stone-500 font-medium mb-1">Plantões no Mês</div>
                        <div className="text-3xl font-bold">{monthEntries.length}</div>
                      </div>
                      <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex flex-col items-center text-center">
                        <div className="bg-indigo-50 p-3 rounded-full text-indigo-600 mb-4">
                          <FileText size={24} />
                        </div>
                        <div className="text-sm text-stone-500 font-medium mb-1">Média por Contrato</div>
                        <div className="text-3xl font-bold">
                          {totalContracts > 0 ? (monthEntries.length / totalContracts).toFixed(1) : 0}
                        </div>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4">
                        <h3 className="font-bold text-stone-900">Plantões por Setor</h3>
                        <div className="space-y-3">
                          {sectors.map(sector => {
                            const count = monthEntries.filter(e => e.sectorId === sector.id).length;
                            const percentage = monthEntries.length > 0 ? (count / monthEntries.length * 100).toFixed(0) : 0;
                            
                            return (
                              <div key={sector.id} className="space-y-1">
                                <div className="flex justify-between text-xs font-medium">
                                  <span className="text-stone-600">{sector.name}</span>
                                  <span className="text-stone-900">{count} ({percentage}%)</span>
                                </div>
                                <div className="w-full bg-stone-100 h-1.5 rounded-full overflow-hidden">
                                  <div 
                                    className="bg-stone-900 h-full transition-all duration-500" 
                                    style={{ width: `${percentage}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4">
                        <h3 className="font-bold text-stone-900">Distribuição por Turno</h3>
                        <div className="grid grid-cols-2 gap-4">
                          {SHIFTS.map(shift => {
                            const count = monthEntries.filter(e => e.shift === shift).length;
                            return (
                              <div key={shift} className="p-4 bg-stone-50 rounded-xl border border-stone-100 flex flex-col items-center">
                                <div className="text-[10px] uppercase font-bold text-stone-400 mb-1">{shift}</div>
                                <div className="text-2xl font-bold text-stone-900">{count}</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
                      <div className="p-6 border-b border-stone-200 flex items-center justify-between">
                        <h3 className="font-bold">Resumo por Profissional</h3>
                        <span className="text-xs text-stone-400 uppercase font-semibold tracking-wider">
                          {currentDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })}
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-stone-50 text-xs font-bold text-stone-500 uppercase tracking-wider">
                              <th className="px-6 py-4">Profissional</th>
                              <th className="px-6 py-4">Cargo</th>
                              <th className="px-6 py-4">Plantões</th>
                              <th className="px-6 py-4">Setores Atuados</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-100">
                            {professionals.flatMap(prof => {
                              const isDoubleContract = prof.availableShifts?.includes('Matutino') && prof.availableShifts?.includes('Vespertino');
                              const profEntries = monthEntries.filter(e => e.professionalId === prof.id);

                              const contracts = isDoubleContract ? [
                                { label: 'Contrato 1 (M)', filter: (e: ScheduleEntry) => e.shift === 'Matutino' },
                                { label: 'Contrato 2 (V)', filter: (e: ScheduleEntry) => e.shift === 'Vespertino' }
                              ] : [
                                { label: '', filter: () => true }
                              ];

                              return contracts.map((contract, idx) => {
                                const filteredEntries = profEntries.filter(contract.filter);
                                
                                const sectorCounts = filteredEntries.reduce((acc, entry) => {
                                  const sector = sectors.find(s => s.id === entry.sectorId);
                                  if (sector) {
                                    acc[sector.name] = (acc[sector.name] || 0) + 1;
                                  }
                                  return acc;
                                }, {} as Record<string, number>);

                                return (
                                  <tr key={`${prof.id}-${idx}`} className="hover:bg-stone-50 transition-colors">
                                    <td className="px-6 py-4">
                                      <div className="flex items-center gap-3">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${prof.color}`}>
                                          {prof.name.charAt(0)}
                                        </div>
                                        <div className="flex flex-col">
                                          <span className="font-medium">{prof.name}</span>
                                          {contract.label && (
                                            <span className="text-[9px] text-stone-400 font-bold uppercase tracking-tighter">
                                              {contract.label}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-6 py-4 text-sm text-stone-500">{prof.role}</td>
                                    <td className="px-6 py-4">
                                      <span className="px-2 py-1 bg-stone-900 text-white rounded-md text-xs font-bold w-fit">{filteredEntries.length} Plantões</span>
                                    </td>
                                    <td className="px-6 py-4">
                                      <div className="flex flex-wrap gap-1">
                                        {Object.entries(sectorCounts).map(([name, count]) => (
                                          <span key={name} className="px-2 py-0.5 bg-stone-50 border border-stone-100 rounded text-[10px] text-stone-600">
                                            {name}: <span className="font-bold">{count}</span>
                                          </span>
                                        ))}
                                        {filteredEntries.length === 0 && <span className="text-xs text-stone-300 italic">Nenhum</span>}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              });
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                );
              })()}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Add Entry Modal */}
      <AnimatePresence>
        {isAddingEntry && (
          <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddingEntry(null)}
              className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl p-8 space-y-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold">Adicionar à Escala</h3>
                <button onClick={() => setIsAddingEntry(null)} className="p-2 hover:bg-stone-100 rounded-full">
                  <X size={20} />
                </button>
              </div>

              <div className="text-sm text-stone-500">
                {new Date(isAddingEntry.date + 'T12:00:00').toLocaleDateString('pt-BR', { dateStyle: 'full' })}
                <br />
                Setor: <span className="font-semibold text-stone-900">{sectors.find(s => s.id === isAddingEntry.sectorId)?.name}</span>
              </div>

              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.target as HTMLFormElement;
                  const profId = (form.elements.namedItem('prof') as HTMLSelectElement).value;
                  const shift = (form.elements.namedItem('shift') as HTMLSelectElement).value as Shift;
                  if (profId && shift) {
                    addEntry(profId, isAddingEntry.sectorId, isAddingEntry.date, shift);
                  }
                }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Profissional</label>
                  <select 
                    name="prof"
                    required
                    className="w-full px-4 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all bg-white"
                  >
                    <option value="">Selecione...</option>
                    {professionals.map(p => (
                      <option key={p.id} value={p.id}>{p.name} ({p.role})</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Turno</label>
                  <select 
                    name="shift"
                    required
                    className="w-full px-4 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all bg-white"
                  >
                    {SHIFTS.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <button className="w-full bg-stone-900 text-white py-3 rounded-2xl font-semibold hover:bg-stone-800 transition-colors">
                  Confirmar Escala
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Professional Modal */}
      <AnimatePresence>
        {editingProfessional && (
          <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingProfessional(null)}
              className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl p-8 space-y-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold">Editar Profissional</h3>
                <button onClick={() => setEditingProfessional(null)} className="p-2 hover:bg-stone-100 rounded-full">
                  <X size={20} />
                </button>
              </div>

              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.target as HTMLFormElement;
                  const name = (form.elements.namedItem('name') as HTMLInputElement).value;
                  const role = (form.elements.namedItem('role') as HTMLInputElement).value;
                  
                  const availableDays: number[] = [];
                  for (let i = 0; i < 7; i++) {
                    if ((form.elements.namedItem(`day-${i}`) as HTMLInputElement).checked) {
                      availableDays.push(i);
                    }
                  }

                  const availableShifts: Shift[] = [];
                  SHIFTS.forEach(shift => {
                    if ((form.elements.namedItem(`shift-${shift}`) as HTMLInputElement).checked) {
                      availableShifts.push(shift);
                    }
                  });

                  if (name && role) {
                    updateProfessional(editingProfessional.id, { name, role, availableDays, availableShifts });
                  }
                }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Nome</label>
                  <input 
                    name="name"
                    required
                    defaultValue={editingProfessional.name}
                    className="w-full px-4 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Cargo</label>
                  <input 
                    name="role"
                    required
                    defaultValue={editingProfessional.role}
                    className="w-full px-4 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                  />
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Dias Disponíveis</label>
                    <div className="grid grid-cols-7 gap-1">
                      {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((day, i) => (
                        <label key={i} className="flex flex-col items-center gap-1 p-2 rounded-lg border border-stone-100 hover:bg-stone-50 cursor-pointer">
                          <span className="text-[10px] font-bold">{day}</span>
                          <input 
                            type="checkbox" 
                            name={`day-${i}`} 
                            defaultChecked={editingProfessional.availableDays?.includes(i) ?? (i !== 0 && i !== 6)} 
                            className="rounded text-stone-900" 
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Turnos Disponíveis</label>
                    <div className="flex gap-4">
                      {SHIFTS.map(shift => (
                        <label key={shift} className="flex items-center gap-2 p-2 rounded-lg border border-stone-100 hover:bg-stone-50 cursor-pointer flex-1 justify-center">
                          <input 
                            type="checkbox" 
                            name={`shift-${shift}`} 
                            defaultChecked={editingProfessional.availableShifts?.includes(shift) ?? true} 
                            className="rounded text-stone-900" 
                          />
                          <span className="text-xs font-bold">{shift}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <button className="w-full bg-stone-900 text-white py-3 rounded-2xl font-semibold hover:bg-stone-800 transition-colors">
                  Salvar Alterações
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Sector Modal */}
      <AnimatePresence>
        {editingSector && (
          <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingSector(null)}
              className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl p-8 space-y-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold">Editar Setor</h3>
                <button onClick={() => setEditingSector(null)} className="p-2 hover:bg-stone-100 rounded-full">
                  <X size={20} />
                </button>
              </div>

              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.target as HTMLFormElement;
                  const name = (form.elements.namedItem('name') as HTMLInputElement).value;
                  if (name) {
                    updateSector(editingSector.id, name);
                  }
                }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Nome do Setor</label>
                  <input 
                    name="name"
                    required
                    defaultValue={editingSector.name}
                    className="w-full px-4 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                  />
                </div>
                <button className="w-full bg-stone-900 text-white py-3 rounded-2xl font-semibold hover:bg-stone-800 transition-colors">
                  Salvar Alterações
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Notifications & Confirmations */}
      <AnimatePresence>
        {notification && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-2xl shadow-2xl font-bold text-sm ${
              notification.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
            }`}
          >
            {notification.message}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmClear && (
          <div className="no-print fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-stone-900/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl p-10 text-center space-y-6"
            >
              <div className="w-20 h-20 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
                <Trash2 size={40} />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-black text-stone-900">Limpar Escala?</h3>
                <p className="text-stone-500 font-medium">Esta ação apagará todos os plantões do mês selecionado. Não é possível desfazer.</p>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => setConfirmClear(false)}
                  className="flex-1 py-4 rounded-2xl font-bold text-stone-600 bg-stone-100 hover:bg-stone-200 transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  onClick={() => {
                    executeClearSchedule();
                    setConfirmClear(false);
                  }}
                  className="flex-1 py-4 rounded-2xl font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors"
                >
                  Sim, Limpar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingAction && (
          <div className="no-print fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-stone-900/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl p-10 space-y-6"
            >
              <div className="text-center space-y-2">
                <h3 className="text-2xl font-black text-stone-900">{pendingAction.title}</h3>
                <p className="text-stone-500 font-medium">Digite a senha para confirmar esta ação.</p>
              </div>
              
              <div className="space-y-4">
                <input 
                  type="password"
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setPasswordError(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (passwordInput === '1234') {
                        pendingAction.action();
                        setPendingAction(null);
                        setPasswordInput('');
                        setPasswordError(false);
                      } else {
                        setPasswordError(true);
                      }
                    }
                  }}
                  placeholder="Senha de 4 dígitos"
                  className={`w-full px-6 py-4 rounded-2xl border-2 text-center text-2xl tracking-[1em] font-black focus:outline-none transition-all ${
                    passwordError ? 'border-rose-500 bg-rose-50' : 'border-stone-100 focus:border-stone-900 bg-stone-50'
                  }`}
                  autoFocus
                />
                {passwordError && (
                  <p className="text-rose-500 text-sm font-bold text-center">Senha incorreta. Tente novamente.</p>
                )}
              </div>

              <div className="flex gap-3">
                <button 
                  onClick={() => {
                    setPendingAction(null);
                    setPasswordInput('');
                    setPasswordError(false);
                  }}
                  className="flex-1 py-4 rounded-2xl font-bold text-stone-600 bg-stone-100 hover:bg-stone-200 transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  onClick={() => {
                    if (passwordInput === '1234') {
                      pendingAction.action();
                      setPendingAction(null);
                      setPasswordInput('');
                      setPasswordError(false);
                    } else {
                      setPasswordError(true);
                    }
                  }}
                  className="flex-1 py-4 rounded-2xl font-bold text-white bg-stone-900 hover:bg-stone-800 transition-colors"
                >
                  Confirmar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDelete && (
          <div className="no-print fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-stone-900/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl p-10 text-center space-y-6"
            >
              <div className="w-20 h-20 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
                <Trash2 size={40} />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-black text-stone-900">Remover {confirmDelete.type === 'prof' ? 'Profissional' : 'Setor'}?</h3>
                <p className="text-stone-500 font-medium">Você está prestes a remover <span className="font-bold text-stone-900">{confirmDelete.name}</span>. Todos os plantões vinculados também serão apagados.</p>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 py-4 rounded-2xl font-bold text-stone-600 bg-stone-100 hover:bg-stone-200 transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  onClick={() => {
                    if (confirmDelete.type === 'prof') removeProfessional(confirmDelete.id);
                    else removeSector(confirmDelete.id);
                    setConfirmDelete(null);
                  }}
                  className="flex-1 py-4 rounded-2xl font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors"
                >
                  Sim, Remover
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Print-only View (Simplified Table for A4) */}
      <div className="print-only p-0 font-sans text-black">
        <div className="flex justify-between items-center mb-4 border-b-2 border-black pb-2">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-2xl font-black uppercase tracking-tight leading-none">Escala de Supervisão de Enfermagem</h1>
              <p className="text-[12px] text-stone-700 font-bold uppercase tracking-widest">Gestão de Escalas de Enfermagem</p>
            </div>
          </div>
          <div className="text-right">
            <h2 className="text-xl font-bold text-black uppercase">Escala de Trabalho</h2>
            <p className="text-stone-800 font-bold capitalize">
              {currentDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })}
            </p>
          </div>
        </div>
        
        <div className="overflow-visible">
          <table className="w-full border-collapse text-[9px] table-fixed border-black">
            <thead>
              <tr className="bg-stone-100">
                <th className="border border-black p-1 text-left w-[8%] font-black uppercase text-black">Setor</th>
                <th className="border border-black p-1 text-center w-[2%] font-black uppercase text-black">T</th>
                {daysInMonth.map(day => {
                  const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                  return (
                    <th 
                      key={day.getTime()} 
                      className={`border border-black p-0 text-center ${isWeekend ? 'bg-stone-200 text-black w-[1.2%]' : 'text-black w-[3.5%]'}`}
                    >
                      <div className="font-black text-[10px]">{day.getDate()}</div>
                      <div className="text-[6px] font-bold uppercase">
                        {day.toLocaleString('pt-BR', { weekday: 'short' }).slice(0, 1)}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sectors.map((sector, idx) => (
                <Fragment key={sector.id}>
                  {/* Matutino Row */}
                  <tr className="border-t-2 border-black">
                    <td rowSpan={2} className="border border-black p-1 font-black text-black truncate text-[10px]">
                      {sector.name}
                    </td>
                    <td className="border border-black p-1 font-black text-black text-center text-[9px]">
                      <div className="min-h-[24px] flex items-center justify-center">M</div>
                    </td>
                    {daysInMonth.map(day => {
                      const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                      const slotEntries = getEntriesForSlot(formatDate(day), sector.id);
                      const matutino = slotEntries.filter(e => e.shift === 'Matutino');
                      
                      return (
                        <td 
                          key={day.getTime()} 
                          className={`border border-black p-0.5 text-center ${isWeekend ? 'bg-stone-50' : ''}`}
                        >
                          <div className="min-h-[24px] flex items-center justify-center">
                            {matutino.length > 0 ? (
                              <span className="font-bold text-black truncate text-[9px]">
                                {isWeekend ? professionals.find(p => p.id === matutino[0].professionalId)?.name.charAt(0) : professionals.find(p => p.id === matutino[0].professionalId)?.name.split(' ').pop()}
                              </span>
                            ) : (
                              <span className="text-[6px] text-stone-300">-</span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                  {/* Vespertino Row */}
                  <tr className="border-b-2 border-black">
                    <td className="border border-black p-1 font-black text-black text-center text-[9px]">
                      <div className="min-h-[24px] flex items-center justify-center">V</div>
                    </td>
                    {daysInMonth.map(day => {
                      const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                      const slotEntries = getEntriesForSlot(formatDate(day), sector.id);
                      const vespertino = slotEntries.filter(e => e.shift === 'Vespertino');
                      
                      return (
                        <td 
                          key={day.getTime()} 
                          className={`border border-black p-0.5 text-center ${isWeekend ? 'bg-stone-50' : ''}`}
                        >
                          <div className="min-h-[24px] flex items-center justify-center">
                            {vespertino.length > 0 ? (
                              <span className="font-bold text-black truncate text-[9px]">
                                {isWeekend ? professionals.find(p => p.id === vespertino[0].professionalId)?.name.charAt(0) : professionals.find(p => p.id === vespertino[0].professionalId)?.name.split(' ').pop()}
                              </span>
                            ) : (
                              <span className="text-[6px] text-stone-300">-</span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                  {idx < sectors.length - 1 && (
                    <tr className="h-4"><td colSpan={daysInMonth.length + 2} className="border-0"></td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-8">
          <div className="space-y-2">
            <h3 className="text-[12px] font-black uppercase text-black tracking-widest">Legenda de Turnos</h3>
            <div className="flex gap-4">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-black">M - Matutino</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-black">V - Vespertino</span>
              </div>
            </div>
          </div>
          
          <div className="col-span-2 flex justify-end items-end gap-16 pt-4">
            <div className="text-center">
              <div className="border-t border-black w-48 pt-1">
                <p className="text-[10px] font-black uppercase text-black">Responsável Técnico</p>
                <p className="text-[8px] text-stone-700">Assinatura e Carimbo</p>
              </div>
            </div>
            <div className="text-center">
              <div className="border-t border-black w-48 pt-1">
                <p className="text-[10px] font-black uppercase text-black">Direção Geral</p>
                <p className="text-[8px] text-stone-700">Assinatura e Carimbo</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-2 border-t border-black flex justify-between items-center text-[8px] text-stone-600 font-medium">
          <div>Documento gerado eletronicamente em {new Date().toLocaleString('pt-BR')}</div>
          <div className="italic">Página 1 de 1</div>
        </div>


        {/* Print-only Summary Table */}
        <div className="no-print mt-12 pt-8 border-t border-black">
          <h2 className="text-xl font-bold mb-4 uppercase text-center">Resumo por Profissional</h2>
          <table className="w-full border-collapse border border-black text-[10px]">
            <thead>
              <tr className="bg-stone-100">
                <th className="border border-black p-1 text-left">Profissional</th>
                <th className="border border-black p-1 text-left">Cargo</th>
                <th className="border border-black p-1 text-center">Plantões</th>
                <th className="border border-black p-1 text-left">Setores Atuados</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const year = currentDate.getFullYear();
                const month = currentDate.getMonth() + 1;
                const monthStr = `${year}-${String(month).padStart(2, '0')}`;
                const monthEntries = entries.filter(e => e.date && e.date.startsWith(monthStr));

                return professionals.flatMap(prof => {
                  const availableShifts = prof.availableShifts || [];
                  const profEntries = monthEntries.filter(e => e.professionalId === prof.id);

                  // If professional has multiple shifts, show them separately
                  const contracts = availableShifts.length > 1 
                    ? availableShifts.map(shift => ({
                        label: `Turno ${shift.charAt(0)}`,
                        filter: (e: ScheduleEntry) => e.shift === shift
                      }))
                    : [{ label: '', filter: () => true }];

                  return contracts.map((contract, idx) => {
                    const filteredEntries = profEntries.filter(contract.filter);
                    // Only show if there are entries or if it's the only contract
                    if (filteredEntries.length === 0 && availableShifts.length > 1) return null;

                    const sectorCounts = filteredEntries.reduce((acc, entry) => {
                      const sector = sectors.find(s => s.id === entry.sectorId);
                      if (sector) acc[sector.name] = (acc[sector.name] || 0) + 1;
                      return acc;
                    }, {} as Record<string, number>);

                    return (
                      <tr key={`${prof.id}-${idx}`}>
                        <td className="border border-black p-1">
                          <span className="font-bold text-black">{prof.name}</span>
                          {contract.label && <span className="ml-1 text-[8px] text-stone-700">({contract.label})</span>}
                        </td>
                        <td className="border border-black p-1 text-black">{prof.role}</td>
                        <td className="border border-black p-1 text-center font-bold text-black">{filteredEntries.length}</td>
                        <td className="border border-black p-1 text-black">
                          {Object.entries(sectorCounts).map(([name, count]) => `${name}: ${count}`).join(', ')}
                        </td>
                      </tr>
                    );
                  }).filter(Boolean);
                });
              })()}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
