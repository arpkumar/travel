import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Lock,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { SplitMember, SplitMode, TripExpense, TripPlanState } from '../types/travel';
import { PLANNER_LOCATIONS } from '../data/routes';
import { calculateBudgetSplit, formatInr } from '../utils/travelRules';

interface TripPlannerSplitProps {
  plan: TripPlanState;
  onUpdatePlan: (next: TripPlanState) => void;
  onPaySplitShare: (params: {
    label: string;
    amount: number;
    memberId?: string;
    payAllPending?: boolean;
  }) => void;
  onSaveToCloud: () => Promise<void>;
  isSignedIn: boolean;
  saveFeedback: string | null;
}

export function TripPlannerSplit({
  plan,
  onUpdatePlan,
  onPaySplitShare,
  onSaveToCloud,
  isSignedIn,
  saveFeedback,
}: TripPlannerSplitProps) {
  const [newExpTitle, setNewExpTitle] = useState('');
  const [newExpCategory, setNewExpCategory] = useState<TripExpense['category']>('Bus Charter');
  const [newExpDay, setNewExpDay] = useState(1);
  const [newExpAmount, setNewExpAmount] = useState('');
  const [expError, setExpError] = useState<string | null>(null);

  const [newMemberName, setNewMemberName] = useState('');
  const [memberError, setMemberError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const totalBudget = useMemo(
    () => plan.expenses.reduce((sum, item) => sum + Math.max(0, Math.round(item.amount)), 0),
    [plan.expenses],
  );

  const splitResult = useMemo(
    () => calculateBudgetSplit(totalBudget, plan.members, plan.splitMode),
    [totalBudget, plan.members, plan.splitMode],
  );

  const totalPaidByGroup = splitResult.members.reduce((sum, m) => sum + m.paidAmount, 0);
  const remainingGroupDue = Math.max(0, totalBudget - totalPaidByGroup);

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    setExpError(null);
    const title = newExpTitle.trim();
    const amt = Number(newExpAmount);
    if (title.length < 2) {
      setExpError('Enter an expense description (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0 || amt > 500000) {
      setExpError('Enter a valid amount in ₹ (1 to 5,00,000).');
      return;
    }
    const nextExpense: TripExpense = {
      id: `exp_${Date.now()}`,
      title,
      category: newExpCategory,
      dayNumber: Math.max(1, Math.min(14, newExpDay)),
      amount: Math.round(amt),
    };
    onUpdatePlan({
      ...plan,
      expenses: [...plan.expenses, nextExpense],
    });
    setNewExpTitle('');
    setNewExpAmount('');
  };

  const handleRemoveExpense = (id: string) => {
    onUpdatePlan({
      ...plan,
      expenses: plan.expenses.filter((e) => e.id !== id),
    });
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    setMemberError(null);
    const name = newMemberName.trim();
    if (name.length < 2 || name.length > 40) {
      setMemberError('Enter a group member name (2–40 characters).');
      return;
    }
    if (plan.members.length >= 12) {
      setMemberError('Maximum 12 members per budget split group.');
      return;
    }
    const nextMembers: SplitMember[] = [
      ...plan.members,
      {
        id: `mem_${Date.now()}`,
        name,
        percentage: 0,
        exactAmount: 0,
        computedShare: 0,
        paidAmount: 0,
        paymentStatus: 'pending',
      },
    ];
    const evenPct = Number((100 / nextMembers.length).toFixed(1));
    const adjusted = nextMembers.map((m, idx) => ({
      ...m,
      percentage: idx === nextMembers.length - 1 ? Number((100 - evenPct * (nextMembers.length - 1)).toFixed(1)) : evenPct,
    }));
    onUpdatePlan({
      ...plan,
      members: adjusted,
    });
    setNewMemberName('');
  };

  const handleRemoveMember = (id: string) => {
    if (plan.members.length <= 1) return;
    const remaining = plan.members.filter((m) => m.id !== id);
    const evenPct = Number((100 / remaining.length).toFixed(1));
    const adjusted = remaining.map((m, idx) => ({
      ...m,
      percentage: idx === remaining.length - 1 ? Number((100 - evenPct * (remaining.length - 1)).toFixed(1)) : evenPct,
    }));
    onUpdatePlan({
      ...plan,
      members: adjusted,
    });
  };

  const handleModeChange = (mode: SplitMode) => {
    const recalculated = calculateBudgetSplit(totalBudget, plan.members, plan.splitMode);
    onUpdatePlan({
      ...plan,
      splitMode: mode,
      members: recalculated.members,
    });
  };

  const handleMemberShareEdit = (memberId: string, field: 'percentage' | 'exactAmount', rawValue: string) => {
    const val = Math.max(0, Number(rawValue) || 0);
    onUpdatePlan({
      ...plan,
      members: plan.members.map((m) => (m.id === memberId ? { ...m, [field]: val } : m)),
    });
  };

  const handleCloudSave = async () => {
    setSaving(true);
    try {
      await onSaveToCloud();
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-7">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <p className="text-sm font-semibold text-amber-800">
            In-App Travel &amp; Wedding Charter Budget Splitter
          </p>
          <h1
            className="font-display font-bold text-slate-950 tracking-tight leading-tight"
            style={{ fontSize: 'clamp(1.75rem, 2.8vw, 2.4rem)', textWrap: 'balance' }}
          >
            Plan your bus charter or group trip and split every rupee in-app.
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
            Combine your Thakur Travels whole-bus booking (₹10,000 largest bus or ₹6,000 standard bus) with decorations,
            refreshments, or group tickets, and settle each member&apos;s share via our verified payment gateway.
          </p>
        </div>

        <div className="flex flex-col items-start md:items-end gap-1.5">
          <button
            type="button"
            disabled={saving}
            onClick={handleCloudSave}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <CloudUpload className="w-4 h-4" />
            {saving ? 'Saving…' : isSignedIn ? 'Save Plan to Cloud' : 'Save Plan Locally'}
          </button>
          {saveFeedback && <p className="text-xs font-medium text-emerald-700">{saveFeedback}</p>}
        </div>
      </div>

      {/* Trip Route & Dates Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-1">
          <label htmlFor="plan-title" className="block text-xs font-semibold text-slate-600 mb-1">
            Event / Trip Name
          </label>
          <input
            id="plan-title"
            type="text"
            value={plan.title}
            maxLength={100}
            onChange={(e) => onUpdatePlan({ ...plan, title: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-medium text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
        </div>

        <div>
          <label htmlFor="plan-origin" className="block text-xs font-semibold text-slate-600 mb-1">
            Pickup Stand
          </label>
          <select
            id="plan-origin"
            value={plan.origin}
            onChange={(e) => onUpdatePlan({ ...plan, origin: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
          >
            {PLANNER_LOCATIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="plan-destination" className="block text-xs font-semibold text-slate-600 mb-1">
            Destination
          </label>
          <select
            id="plan-destination"
            value={plan.destination}
            onChange={(e) => onUpdatePlan({ ...plan, destination: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
          >
            {PLANNER_LOCATIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="plan-start" className="block text-xs font-semibold text-slate-600 mb-1">
            Event / Outbound Date
          </label>
          <input
            id="plan-start"
            type="date"
            value={plan.startDate}
            onChange={(e) => onUpdatePlan({ ...plan, startDate: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
        </div>

        <div>
          <label htmlFor="plan-return" className="block text-xs font-semibold text-slate-600 mb-1">
            Return Date
          </label>
          <input
            id="plan-return"
            type="date"
            value={plan.returnDate}
            onChange={(e) => onUpdatePlan({ ...plan, returnDate: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Itinerary & Expense Ledger */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950">
                01. Event &amp; Travel Expenses
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {plan.expenses.length} planned item{plan.expenses.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Total Group Budget</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-950">
                {formatInr(totalBudget)}
              </p>
            </div>
          </div>

          <ul className="divide-y divide-slate-100">
            {plan.expenses.map((item) => (
              <li key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-950 truncate">{item.title}</p>
                  <p className="text-xs text-slate-500">
                    Day {item.dayNumber} · {item.category}
                    {item.isLinkedBusFare ? ' · Synced from Bus Booking' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-bold font-mono tabular-nums text-slate-950">
                    {formatInr(item.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveExpense(item.id)}
                    aria-label={`Remove expense ${item.title}`}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          {/* Add Expense Form */}
          <form onSubmit={handleAddExpense} className="pt-4 border-t border-slate-200 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Add Event or Travel Expense
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5">
                <label htmlFor="expense-title" className="sr-only">
                  Expense title
                </label>
                <input
                  id="expense-title"
                  type="text"
                  placeholder="e.g., Bus Garland & Ribbon"
                  value={newExpTitle}
                  onChange={(e) => setNewExpTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="expense-category" className="sr-only">
                  Category
                </label>
                <select
                  id="expense-category"
                  value={newExpCategory}
                  onChange={(e) => setNewExpCategory(e.target.value as TripExpense['category'])}
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                >
                  <option value="Bus Charter">Bus Charter</option>
                  <option value="Bus Tickets">Bus Tickets</option>
                  <option value="Decoration & Event">Decoration &amp; Event</option>
                  <option value="Meals">Meals</option>
                  <option value="Local Transit">Local Transit</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="expense-day" className="sr-only">
                  Day number
                </label>
                <input
                  id="expense-day"
                  type="number"
                  min={1}
                  max={14}
                  value={newExpDay}
                  onChange={(e) => setNewExpDay(Number(e.target.value) || 1)}
                  aria-label="Itinerary day number"
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="expense-amount" className="sr-only">
                  Amount in rupees
                </label>
                <input
                  id="expense-amount"
                  type="number"
                  min={1}
                  placeholder="₹"
                  value={newExpAmount}
                  onChange={(e) => setNewExpAmount(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
            </div>

            {expError && (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {expError}
              </p>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Expense to Plan
            </button>
          </form>
        </div>

        {/* Right: Family / Group Budget Splitter & Direct In-App Payment */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950">
                02. Split Budget &amp; Settle In-App
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                {splitResult.members.length} member{splitResult.members.length === 1 ? '' : 's'}
                <span aria-hidden="true">·</span>
                Settled {formatInr(totalPaidByGroup)} of {formatInr(totalBudget)}
              </p>
            </div>

            <div
              role="group"
              aria-label="Budget split mode"
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: 'equal', label: 'Equal' },
                  { id: 'percentage', label: 'Percent %' },
                  { id: 'exact', label: 'Exact ₹' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleModeChange(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    plan.splitMode === opt.id
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {!splitResult.isValid && splitResult.validationMessage && (
            <div role="alert" className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs font-medium text-amber-900">
              {splitResult.validationMessage}
            </div>
          )}

          {/* Member Rows */}
          <div className="space-y-3">
            {splitResult.members.map((member) => {
              const dueForMember = Math.max(0, member.computedShare - member.paidAmount);
              return (
                <div
                  key={member.id}
                  className="p-4 rounded-xl border border-slate-200 bg-[#F7F8FA] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-950 truncate">{member.name}</span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        ({member.percentage}%)
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {member.paymentStatus === 'paid' ? (
                        <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Paid via Gateway {member.receiptRef ? `· ${member.receiptRef}` : ''}
                        </span>
                      ) : (
                        <span>Due: {formatInr(dueForMember)}</span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {plan.splitMode === 'percentage' && (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          aria-label={`Percentage share for ${member.name}`}
                          value={member.percentage}
                          onChange={(e) => handleMemberShareEdit(member.id, 'percentage', e.target.value)}
                          className="w-16 h-9 px-2 rounded-lg border border-slate-300 bg-white text-right text-xs font-mono tabular-nums text-slate-950"
                        />
                        <span className="text-xs text-slate-500">%</span>
                      </div>
                    )}

                    {plan.splitMode === 'exact' && (
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-slate-500">₹</span>
                        <input
                          type="number"
                          min={0}
                          aria-label={`Exact rupee share for ${member.name}`}
                          value={member.exactAmount}
                          onChange={(e) => handleMemberShareEdit(member.id, 'exactAmount', e.target.value)}
                          className="w-24 h-9 px-2 rounded-lg border border-slate-300 bg-white text-right text-xs font-mono tabular-nums text-slate-950"
                        />
                      </div>
                    )}

                    <span className="text-base font-bold font-mono tabular-nums text-slate-950 min-w-[74px] text-right">
                      {formatInr(member.computedShare)}
                    </span>

                    {dueForMember > 0 && (
                      <button
                        type="button"
                        disabled={!splitResult.isValid}
                        onClick={() =>
                          onPaySplitShare({
                            label: `${member.name}'s share · ${plan.title}`,
                            amount: dueForMember,
                            memberId: member.id,
                          })
                        }
                        aria-label={`Pay ${member.name}'s share of ${formatInr(dueForMember)}`}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Pay Share
                      </button>
                    )}

                    {plan.members.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(member.id)}
                        aria-label={`Remove member ${member.name}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-white transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add Group Member Form */}
          <form onSubmit={handleAddMember} className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <label htmlFor="add-traveler-name" className="sr-only">
              Add group member name
            </label>
            <input
              id="add-traveler-name"
              type="text"
              placeholder="Add family/group member (e.g., Manoj Rai)"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              className="flex-1 h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Add Member
            </button>
          </form>
          {memberError && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {memberError}
            </p>
          )}

          {/* Pay Full Remaining Group Total CTA */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">Remaining Group Balance</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-950">
                {formatInr(remainingGroupDue)}
              </p>
            </div>
            <button
              type="button"
              disabled={!splitResult.isValid || remainingGroupDue <= 0}
              onClick={() =>
                onPaySplitShare({
                  label: `Full group settlement · ${plan.title}`,
                  amount: remainingGroupDue,
                  payAllPending: true,
                })
              }
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-slate-950 hover:bg-amber-600 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              <Lock className="w-4 h-4" />
              {remainingGroupDue <= 0 ? 'All Shares Settled' : 'Pay Remaining Group Total'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
