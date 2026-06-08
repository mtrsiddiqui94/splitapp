import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  Alert, StatusBar, Modal, KeyboardAvoidingView,
  Platform, SafeAreaView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ════════════════════════════════════════════
//  THEME  — clean light with purple accents
// ════════════════════════════════════════════
const T = {
  bg:          '#F0EFFE',
  card:        '#FFFFFF',
  cardAlt:     '#F7F5FF',
  border:      '#E4DEFF',
  primary:     '#6C4EF0',
  primaryDark: '#5438CC',
  primaryDim:  '#EDE9FF',
  pink:        '#D946A8',
  pinkDim:     '#FCE7F6',
  text:        '#1A1140',
  textSec:     '#6B6590',
  textDim:     '#B3AECC',
  success:     '#16A34A',
  successDim:  '#DCFCE7',
  danger:      '#DC2626',
  dangerDim:   '#FEE2E2',
  white:       '#FFFFFF',
};

const FAMILY_PALETTES = [
  { main: '#6C4EF0', dim: '#EDE9FF', text: '#4C35C9' },
  { main: '#0891B2', dim: '#ECFEFF', text: '#0E7490' },
  { main: '#D97706', dim: '#FEF3C7', text: '#B45309' },
  { main: '#16A34A', dim: '#DCFCE7', text: '#15803D' },
  { main: '#D946A8', dim: '#FCE7F6', text: '#BE185D' },
];

// ════════════════════════════════════════════
//  DEFAULT DATA
// ════════════════════════════════════════════
const DEFAULT_MEMBERS = [
  { id: 'tahir',   name: 'Tahir',   isHead: true,  spouseId: 'tanzila', ci: 0 },
  { id: 'tanzila', name: 'Tanzila', isHead: false, spouseId: 'tahir',   ci: 0 },
  { id: 'daniyal', name: 'Daniyal', isHead: true,  spouseId: 'sanjra',  ci: 1 },
  { id: 'sanjra',  name: 'Sanjra',  isHead: false, spouseId: 'daniyal', ci: 1 },
  { id: 'shahroz', name: 'Shahroz', isHead: true,  spouseId: 'rabiya',  ci: 2 },
  { id: 'rabiya',  name: 'Rabiya',  isHead: false, spouseId: 'shahroz', ci: 2 },
  { id: 'aijaz',   name: 'Aijaz',   isHead: true,  spouseId: 'aapa',    ci: 3 },
  { id: 'aapa',    name: 'Aapa',    isHead: false, spouseId: 'aijaz',   ci: 3 },
  { id: 'pappa',   name: 'Pappa',   isHead: true,  spouseId: null,      ci: 4 },
];

// ════════════════════════════════════════════
//  HELPERS
// ════════════════════════════════════════════
const mkId = () => `${Date.now()}_${Math.random().toString(36).slice(2)}`;

// Show 2 decimals only when value is fractional, else whole number
const fmt = n => {
  const v = Math.round(n * 100) / 100; // cap at 2 decimal places
  if (v % 1 === 0) return v.toLocaleString();
  return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

// Web-safe Alert wrapper
const showAlert = (title, msg, buttons) => {
  if (Platform.OS === 'web') {
    if (!buttons) {
      alert(title ? `${title}: ${msg}` : msg);
      return;
    }
    const dest = buttons.find(b => b.style === 'destructive' || b.text === 'Delete');
    if (dest) {
      if (window.confirm(`${title}\n\n${msg}`)) {
        dest.onPress?.();
      }
    } else {
      alert(title ? `${title}: ${msg}` : msg);
    }
  } else {
    Alert.alert(title, msg, buttons);
  }
};

function units(members) {
  return members.filter(m => m.isHead).map(h => {
    const sp  = h.spouseId ? members.find(m => m.id === h.spouseId) : null;
    const pal = FAMILY_PALETTES[h.ci] ?? FAMILY_PALETTES[0];
    return {
      headId:    h.id,
      headName:  h.name,
      spouseId:  h.spouseId,
      spouseName: sp?.name ?? null,
      pal,
      count:     sp ? 2 : 1,
      memberIds: sp ? [h.id, h.spouseId] : [h.id],
      label:     sp ? `${h.name} & ${sp.name}` : h.name,
    };
  });
}

function calcBal(expenses, members) {
  const us = units(members);
  const b  = {};
  us.forEach(u => { b[u.headId] = 0; });
  expenses.forEach(exp => {
    // Participants array is individual IDs/names, e.g. ['tahir', 'tanzila', 'xyz']
    const parts = exp.participants || [];
    const tp = parts.length;
    if (!tp) return;
    const pp = exp.amount / tp;
    
    parts.forEach(pid => {
      const m = members.find(mm => mm.id === pid);
      if (m) {
        const headId = m.isHead ? m.id : m.spouseId;
        b[headId] = (b[headId] || 0) - pp;
      } else {
        b[pid] = (b[pid] || 0) - pp;
      }
    });
    
    const payer = members.find(mm => mm.id === exp.payerId);
    const payerHeadId = payer ? (payer.isHead ? payer.id : payer.spouseId) : exp.payerId;
    b[payerHeadId] = (b[payerHeadId] || 0) + exp.amount;
  });
  return b;
}

function calcSettle(bal, members) {
  const us = units(members);
  const entities = [];

  // Standard family heads
  us.forEach(u => {
    entities.push({
      id: u.headId,
      name: u.label,
      bal: bal[u.headId] || 0
    });
  });

  // Custom members
  Object.keys(bal).forEach(k => {
    if (!us.find(u => u.headId === k)) {
      entities.push({
        id: k,
        name: k,
        bal: bal[k] || 0
      });
    }
  });

  const d  = entities.filter(e => e.bal < -0.5).map(e => ({ ...e, r: Math.abs(e.bal) })).sort((a,b)=>b.r-a.r);
  const c  = entities.filter(e => e.bal >  0.5).map(e => ({ ...e, r: e.bal })).sort((a,b)=>b.r-a.r);
  const res = [];
  let di=0, ci=0;
  while (di<d.length && ci<c.length) {
    const amt = Math.min(d[di].r, c[ci].r);
    if (amt > 0.5) res.push({ from: d[di].name, to: c[ci].name, amount: amt });
    d[di].r -= amt; c[ci].r -= amt;
    if (d[di].r < 0.5) di++;
    if (c[ci].r < 0.5) ci++;
  }
  return res;
}

// ════════════════════════════════════════════
//  BASE UI COMPONENTS
// ════════════════════════════════════════════
function PrimaryBtn({ title, onPress, disabled, style }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.82}
      style={[{ backgroundColor: T.primary, borderRadius: 14, paddingVertical: 14,
        alignItems: 'center', opacity: disabled ? 0.5 : 1 }, style]}>
      <Text style={{ color: T.white, fontWeight: '700', fontSize: 15, letterSpacing: 0.2 }}>{title}</Text>
    </TouchableOpacity>
  );
}

function GhostBtn({ title, onPress, style }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7}
      style={[{ borderRadius: 14, paddingVertical: 14, alignItems: 'center',
        borderWidth: 1.5, borderColor: T.border }, style]}>
      <Text style={{ color: T.textSec, fontWeight: '600', fontSize: 15 }}>{title}</Text>
    </TouchableOpacity>
  );
}

function Field({ label, value, onChangeText, placeholder, keyboardType }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: 16 }}>
      {label && <Text style={{ color: T.textSec, fontSize: 12, fontWeight: '700', marginBottom: 6, letterSpacing: 0.8 }}>
        {label}
      </Text>}
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder}
        placeholderTextColor={T.textDim} keyboardType={keyboardType || 'default'}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={{ backgroundColor: T.cardAlt, color: T.text, borderWidth: 1.5,
          borderColor: focused ? T.primary : T.border, borderRadius: 12,
          padding: 13, fontSize: 15, fontWeight: '500' }} />
    </View>
  );
}

function Row({ left, right, style }) {
  return (
    <View style={[{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, style]}>
      {left}{right}
    </View>
  );
}

function Tag({ text, color, bg }) {
  return (
    <View style={{ backgroundColor: bg, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 20 }}>
      <Text style={{ color, fontSize: 11, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

// ════════════════════════════════════════════
//  AVATAR
// ════════════════════════════════════════════
function Avatar({ initials, pal, size = 42 }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size/2, backgroundColor: pal.dim,
      alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: pal.text, fontSize: size * 0.32, fontWeight: '900' }}>{initials}</Text>
    </View>
  );
}

// ════════════════════════════════════════════
//  BOTTOM SHEET WRAPPER
// ════════════════════════════════════════════
function Sheet({ visible, onClose, title, children }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(26,17,64,0.55)' }}>
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : undefined} 
          style={{ width: '100%', maxHeight: '92%' }}>
          <View style={{ backgroundColor: T.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' }}>
            {/* Handle */}
            <View style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 4 }}>
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: T.border }} />
            </View>
            <Row left={<Text style={{ color: T.text, fontSize: 18, fontWeight: '800', paddingLeft: 24 }}>{title}</Text>}
              right={<TouchableOpacity onPress={onClose} style={{ padding: 24, paddingVertical: 12 }}>
                <Text style={{ color: T.textSec, fontSize: 22, fontWeight: '300' }}>✕</Text>
              </TouchableOpacity>}
              style={{ paddingBottom: 8 }} />
            <View style={{ height: 1, backgroundColor: T.border }} />
            
            <ScrollView 
              style={{ maxHeight: 500 }}
              contentContainerStyle={{ padding: 24, paddingBottom: 60 }} 
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={true}>
              {children}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

// ════════════════════════════════════════════
//  FAMILY CHIP
// ════════════════════════════════════════════
function FamChip({ unit, selected, onPress }) {
  const { pal } = unit;
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.75}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 12,
        borderRadius: 24, marginRight: 8, marginBottom: 8, borderWidth: 1.5,
        backgroundColor: selected ? pal.dim : T.cardAlt,
        borderColor: selected ? pal.main : T.border }}>
      <View style={{ width: 7, height: 7, borderRadius: 4,
        backgroundColor: selected ? pal.main : T.textDim, marginRight: 6 }} />
      <Text style={{ color: selected ? pal.text : T.textSec, fontSize: 13, fontWeight: '600' }}>
        {unit.label}
      </Text>
    </TouchableOpacity>
  );
}

// ════════════════════════════════════════════
//  ADD EXPENSE SHEET
// ════════════════════════════════════════════
function AddExpenseSheet({ visible, onClose, members, onAdd, showAlert }) {
  const us    = useMemo(() => units(members), [members]);
  const heads = useMemo(() => members.filter(m => m.isHead), [members]);

  const [name,           setName]           = useState('');
  const [amount,         setAmount]         = useState('');
  const [payerId,        setPayerId]        = useState(heads[0]?.id || '');
  const [split,          setSplit]          = useState('equal');
  const [selParts,       setSelParts]       = useState(() => new Set(members.map(m => m.id)));
  const [customMembers,  setCustomMembers]  = useState([]);
  const [newCustomName,  setNewCustomName]  = useState('');
  const [payerSheet,     setPayerSheet]     = useState(false);
  const [showPreviewList, setShowPreviewList] = useState(false);

  useEffect(() => {
    if (visible) {
      setName('');
      setAmount('');
      setSplit('equal');
      setPayerId(heads[0]?.id || '');
      setSelParts(new Set(members.map(m => m.id)));
      setCustomMembers([]);
      setNewCustomName('');
      setShowPreviewList(false);
    }
  }, [visible]);

  const isFamilySelected = (unit) => {
    return unit.memberIds.every(id => selParts.has(id));
  };

  const toggleFamily = (unit) => {
    setSelParts(prev => {
      const next = new Set(prev);
      const allSelected = unit.memberIds.every(id => prev.has(id));
      if (allSelected) {
        unit.memberIds.forEach(id => next.delete(id));
      } else {
        unit.memberIds.forEach(id => next.add(id));
      }
      return next;
    });
  };

  const toggleMember = (id) => {
    setSelParts(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addCustomMember = () => {
    const nameStr = newCustomName.trim();
    if (!nameStr) return;
    
    // Normalize to Title Case (e.g. 'xyz' -> 'Xyz', 'ali khan' -> 'Ali Khan')
    const normalized = nameStr.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');

    // If it matches a default member name (case-insensitive)
    const defaultMatch = members.find(m => m.name.toLowerCase() === normalized.toLowerCase());
    if (defaultMatch) {
      setSelParts(prev => {
        const next = new Set(prev);
        next.add(defaultMatch.id);
        return next;
      });
      setNewCustomName('');
      return;
    }

    // If it already exists in customMembers list (case-insensitive)
    const customMatch = customMembers.find(c => c.toLowerCase() === normalized.toLowerCase());
    if (customMatch) {
      setSelParts(prev => {
        const next = new Set(prev);
        next.add(customMatch);
        return next;
      });
      setNewCustomName('');
      return;
    }

    // Add new custom member
    setCustomMembers(prev => [...prev, normalized]);
    setSelParts(prev => {
      const next = new Set(prev);
      next.add(normalized);
      return next;
    });
    setNewCustomName('');
  };

  const activeParticipants = useMemo(() => {
    if (split === 'equal') {
      // equal means everyone (default members)
      return members.map(m => m.id);
    }
    return [...selParts];
  }, [split, selParts, members]);

  const preview = useMemo(() => {
    const a = parseFloat(amount);
    if (!a || a <= 0) return null;
    const parts = activeParticipants;
    const tp = parts.length;
    if (!tp) return null;
    const pp = a / tp;

    const list = [];
    // Default members
    members.forEach(m => {
      if (parts.includes(m.id)) {
        list.push({
          label: m.name,
          share: pp,
          pal: FAMILY_PALETTES[m.ci] ?? FAMILY_PALETTES[0]
        });
      }
    });
    // Custom members
    customMembers.forEach(nameStr => {
      if (parts.includes(nameStr)) {
        list.push({
          label: nameStr,
          share: pp,
          pal: { main: T.textSec, dim: T.border, text: T.textSec }
        });
      }
    });
    return list;
  }, [amount, activeParticipants, members, customMembers]);

  const submit = () => {
    if (!name.trim())                    return showAlert('⚠️', 'Expense ka naam daalo');
    const a = parseFloat(amount);
    if (!a || a <= 0)                    return showAlert('⚠️', 'Sahi amount daalo');
    if (!payerId)                        return showAlert('⚠️', 'Payer select karo');
    
    const finalParts = activeParticipants;
    if (finalParts.length === 0)         return showAlert('⚠️', 'Kam se kam ek member select karo');

    onAdd({
      id: mkId(),
      name: name.trim(),
      amount: a,
      payerId,
      splitType: split,
      participants: finalParts
    });
    onClose();
  };

  const payer  = members.find(m => m.id === payerId);
  const spouse = payer?.spouseId ? members.find(m => m.id === payer.spouseId) : null;

  return (
    <>
    <Sheet visible={visible} onClose={onClose} title="Expense Add Karo">
      <Field label="EXPENSE KA NAAM" value={name} onChangeText={setName} placeholder="e.g. Pizza, Burger, Travel" />
      <Field label="AMOUNT (PKR)" value={amount} onChangeText={setAmount} placeholder="0" keyboardType="numeric" />

      {/* Payer */}
      <Text style={{ color: T.textSec, fontSize: 12, fontWeight: '700', marginBottom: 8, letterSpacing: 0.8 }}>
        KISNE PAY KIYA?
      </Text>
      <TouchableOpacity onPress={() => setPayerSheet(true)} activeOpacity={0.8}
        style={{ backgroundColor: T.cardAlt, borderWidth: 1.5, borderColor: T.border, borderRadius: 12,
          padding: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {payer && (
            <Avatar initials={payer.name[0] + (spouse?.name[0] || '')}
              pal={FAMILY_PALETTES[payer.ci] ?? FAMILY_PALETTES[0]} size={32} />
          )}
          <View style={{ marginLeft: 10 }}>
            <Text style={{ color: T.text, fontSize: 15, fontWeight: '600' }}>
              {payer ? payer.name : 'Select karo...'}
            </Text>
            {spouse && <Text style={{ color: T.textSec, fontSize: 11 }}>wife: {spouse.name} bhi include hogi</Text>}
          </View>
        </View>
        <Text style={{ color: T.textDim, fontSize: 18 }}>⌄</Text>
      </TouchableOpacity>

      {/* Split type */}
      <Text style={{ color: T.textSec, fontSize: 12, fontWeight: '700', marginBottom: 8, letterSpacing: 0.8 }}>
        SPLIT KAISE?
      </Text>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
        {[
          { id: 'equal',    icon: '👥', title: 'Sab Mein',    sub: 'Barabar division' },
          { id: 'selected', icon: '✅', title: 'Selected',    sub: 'Customize karo'  },
        ].map(o => {
          const active = split === o.id;
          return (
            <TouchableOpacity key={o.id} onPress={() => setSplit(o.id)} activeOpacity={0.8}
              style={{ flex: 1, padding: 12, borderRadius: 14, alignItems: 'center',
                backgroundColor: active ? T.primaryDim : T.cardAlt,
                borderWidth: 2, borderColor: active ? T.primary : T.border }}>
              <Text style={{ fontSize: 22 }}>{o.icon}</Text>
              <Text style={{ color: active ? T.primary : T.textSec, fontWeight: '700', fontSize: 13, marginTop: 4 }}>{o.title}</Text>
              <Text style={{ color: T.textDim, fontSize: 10, marginTop: 1 }}>{o.sub}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Custom/Selected Participants Panel */}
      {split === 'selected' && (
        <View style={{ marginBottom: 16 }}>
          {/* Quick family toggles */}
          <Text style={{ color: T.textSec, fontSize: 11, fontWeight: '700', marginBottom: 6, letterSpacing: 0.5 }}>
            👪 QUICK COUPLE/FAMILY TOGGLE
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 }}>
            {us.map(u => (
              <FamChip
                key={u.headId}
                unit={u}
                selected={isFamilySelected(u)}
                onPress={() => toggleFamily(u)}
              />
            ))}
          </View>

          {/* Individual standard members */}
          <Text style={{ color: T.textSec, fontSize: 11, fontWeight: '700', marginBottom: 6, letterSpacing: 0.5 }}>
            👤 INDIVIDUAL MEMBERS
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {members.map(m => {
              const selected = selParts.has(m.id);
              const pal = FAMILY_PALETTES[m.ci] ?? FAMILY_PALETTES[0];
              return (
                <TouchableOpacity
                  key={m.id}
                  onPress={() => toggleMember(m.id)}
                  activeOpacity={0.8}
                  style={{
                    backgroundColor: selected ? pal.dim : T.cardAlt,
                    borderColor: selected ? pal.main : T.border,
                    borderWidth: 1.5,
                    paddingVertical: 6,
                    paddingHorizontal: 10,
                    borderRadius: 12,
                    flexDirection: 'row',
                    alignItems: 'center'
                  }}
                >
                  <Text style={{ color: selected ? pal.text : T.textSec, fontSize: 13, fontWeight: '600' }}>
                    {m.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Custom other member */}
          <Text style={{ color: T.textSec, fontSize: 11, fontWeight: '700', marginBottom: 6, letterSpacing: 0.5 }}>
            ➕ OTHER MEMBER (XYZ etc)
          </Text>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
            <TextInput
              value={newCustomName}
              onChangeText={setNewCustomName}
              placeholder="Name (e.g. Guest XYZ)"
              placeholderTextColor={T.textDim}
              style={{
                flex: 1,
                backgroundColor: T.cardAlt,
                color: T.text,
                borderWidth: 1.5,
                borderColor: T.border,
                borderRadius: 12,
                paddingHorizontal: 12,
                height: 44,
                fontSize: 14,
                fontWeight: '500'
              }}
            />
            <TouchableOpacity
              onPress={addCustomMember}
              activeOpacity={0.8}
              style={{
                backgroundColor: T.primaryDim,
                borderWidth: 1.5,
                borderColor: T.primary,
                borderRadius: 12,
                width: 60,
                alignItems: 'center',
                justifyContent: 'center',
                height: 44
              }}
            >
              <Text style={{ color: T.primary, fontWeight: '700', fontSize: 13 }}>Add</Text>
            </TouchableOpacity>
          </View>

          {/* Custom members list */}
          {customMembers.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {customMembers.map(c => {
                const selected = selParts.has(c);
                return (
                  <TouchableOpacity
                    key={c}
                    onPress={() => toggleMember(c)}
                    activeOpacity={0.8}
                    style={{
                      backgroundColor: selected ? T.primaryDim : T.cardAlt,
                      borderColor: selected ? T.primary : T.border,
                      borderWidth: 1.5,
                      paddingVertical: 6,
                      paddingHorizontal: 12,
                      borderRadius: 12
                    }}
                  >
                    <Text style={{ color: selected ? T.primary : T.textSec, fontSize: 12, fontWeight: '700' }}>
                      {c} {selected ? '✓' : '✕'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Collapsible Preview */}
      {preview && (
        <View style={{ backgroundColor: T.primaryDim, borderRadius: 14, padding: 14, marginBottom: 16,
          borderWidth: 1, borderColor: T.primary + '40' }}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setShowPreviewList(!showPreviewList)}
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: T.primary, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 }}>
              💡 VIEW PREVIEW ({preview.length} members)
            </Text>
            <Text style={{ color: T.primary, fontSize: 12, fontWeight: '800' }}>
              {showPreviewList ? '▲ Collapse' : '▼ Expand'}
            </Text>
          </TouchableOpacity>

          {showPreviewList && (
            <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: T.primary + '20' }}>
              {preview.map((p, i) => (
                <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between',
                  alignItems: 'center', marginBottom: i < preview.length-1 ? 7 : 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.pal.main, marginRight: 8 }} />
                    <Text style={{ color: T.text, fontSize: 13, fontWeight: '500' }}>{p.label}</Text>
                  </View>
                  <Text style={{ color: T.primary, fontSize: 14, fontWeight: '800' }}>Rs {fmt(p.share)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      <PrimaryBtn title="✓  Expense Add Karo" onPress={submit} />
    </Sheet>

    {/* Payer Picker */}
    <Sheet visible={payerSheet} onClose={() => setPayerSheet(false)} title="Payer Select Karo">
      {heads.map(m => {
        const sp  = m.spouseId ? members.find(mm => mm.id === m.spouseId) : null;
        const pal = FAMILY_PALETTES[m.ci] ?? FAMILY_PALETTES[0];
        const sel = m.id === payerId;
        return (
          <TouchableOpacity key={m.id} onPress={() => { setPayerId(m.id); setPayerSheet(false); }}
            activeOpacity={0.8}
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
              paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: T.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Avatar initials={m.name[0] + (sp?.name[0] || '')} pal={pal} size={44} />
              <View style={{ marginLeft: 12 }}>
                <Text style={{ color: sel ? T.primary : T.text, fontSize: 15, fontWeight: '700' }}>{m.name}</Text>
                {sp && <Text style={{ color: T.textSec, fontSize: 12, marginTop: 1 }}>wife: {sp.name} bhi include hogi</Text>}
              </View>
            </View>
            {sel && <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: T.primary,
              alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: T.white, fontSize: 13 }}>✓</Text>
            </View>}
          </TouchableOpacity>
        );
      })}
    </Sheet>
    </>
  );
}

// ════════════════════════════════════════════
//  TRIP DETAIL SCREEN
// ════════════════════════════════════════════
function TripDetail({ trip, tripExpenses, members, onBack, onAddExpense, onDeleteExpense, showAlert }) {
  const [addOpen,  setAddOpen]  = useState(false);
  const [showSum,  setShowSum]  = useState(false);
  const [expandedExps, setExpandedExps] = useState({});

  const us      = useMemo(() => units(members), [members]);
  const bal     = useMemo(() => calcBal(tripExpenses, members), [tripExpenses, members]);
  const settle  = useMemo(() => calcSettle(bal, members), [bal, members]);
  const total   = tripExpenses.reduce((s, e) => s + e.amount, 0);

  const entities = useMemo(() => {
    const list = [];
    us.forEach(u => {
      list.push({
        id: u.headId,
        name: u.label,
        initials: u.headName[0] + (u.spouseName?.[0] || ''),
        pal: u.pal
      });
    });
    Object.keys(bal).forEach(k => {
      if (!us.find(u => u.headId === k) && Math.abs(bal[k]) > 0.5) {
        list.push({
          id: k,
          name: k,
          initials: k.slice(0, 2).toUpperCase(),
          pal: { main: T.textSec, dim: T.border, text: T.textSec }
        });
      }
    });
    return list;
  }, [us, bal]);

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      {/* ── Header ── */}
      <View style={{ backgroundColor: T.primary, paddingTop: 16, paddingBottom: 20, paddingHorizontal: 20 }}>
        <TouchableOpacity onPress={onBack}
          style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
          <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600' }}>← Trips</Text>
        </TouchableOpacity>
        <Text style={{ color: T.white, fontSize: 22, fontWeight: '900', letterSpacing: -0.3 }}>{trip.name}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 6 }}>
          <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13 }}>
            {trip.date}  •  {tripExpenses.length} expense{tripExpenses.length !== 1 ? 's' : ''}
          </Text>
          <Text style={{ color: T.white, fontSize: 24, fontWeight: '900' }}>Rs {fmt(total)}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 30 }}>
        {/* ── Action row ── */}
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
          <PrimaryBtn title="＋  Expense Add Karo" onPress={() => setAddOpen(true)} style={{ flex: 1 }} />
          <TouchableOpacity onPress={() => setShowSum(!showSum)} activeOpacity={0.8}
            style={{ paddingHorizontal: 16, borderRadius: 14, borderWidth: 1.5, justifyContent: 'center',
              borderColor: showSum ? T.primary : T.border,
              backgroundColor: showSum ? T.primaryDim : T.card }}>
            <Text style={{ fontSize: 20 }}>📊</Text>
          </TouchableOpacity>
        </View>

        {/* ── Summary card ── */}
        {showSum && (
          <View style={{ backgroundColor: T.card, borderRadius: 18, borderWidth: 1, borderColor: T.border,
            padding: 18, marginBottom: 20 }}>
            <Text style={{ color: T.text, fontSize: 15, fontWeight: '800', marginBottom: 14 }}>📊 Summary</Text>

            {/* Balances */}
            {entities.map((u, i) => {
              const b     = bal[u.id] || 0;
              const isPos = b > 0;
              const isZ   = Math.abs(b) < 1;
              return (
                <View key={u.id}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
                    paddingVertical: 10, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: T.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Avatar initials={u.initials} pal={u.pal} size={36} />
                    <Text style={{ marginLeft: 10, color: T.text, fontSize: 14, fontWeight: '600' }}>{u.name}</Text>
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: '800',
                    color: isZ ? T.textSec : isPos ? T.success : T.danger }}>
                    {isPos ? '+' : ''}Rs {fmt(Math.abs(b))}
                  </Text>
                </View>
              );
            })}

            {/* Settlements */}
            {settle.length > 0 && (
              <View style={{ marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: T.border }}>
                <Text style={{ color: T.text, fontSize: 13, fontWeight: '800', marginBottom: 10 }}>🔄 Kisne Kisko Dena Hai</Text>
                {settle.map((s, i) => (
                  <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between',
                    alignItems: 'center', paddingVertical: 8,
                    borderTopWidth: i > 0 ? 1 : 0, borderTopColor: T.border }}>
                    <Text style={{ color: T.text, fontSize: 13 }}>
                      <Text style={{ color: T.danger, fontWeight: '700' }}>{s.from}</Text>
                      <Text style={{ color: T.textDim }}> → </Text>
                      <Text style={{ color: T.success, fontWeight: '700' }}>{s.to}</Text>
                    </Text>
                    <View style={{ backgroundColor: T.primaryDim, paddingVertical: 5,
                      paddingHorizontal: 12, borderRadius: 20 }}>
                      <Text style={{ color: T.primary, fontWeight: '800', fontSize: 13 }}>
                        Rs {fmt(s.amount)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {tripExpenses.length > 0 && settle.length === 0 && (
              <View style={{ marginTop: 10, alignItems: 'center' }}>
                <Text style={{ color: T.success, fontWeight: '700', fontSize: 14 }}>🎉 Sab barabar hain!</Text>
              </View>
            )}
          </View>
        )}

        {/* ── Expenses list ── */}
        {!showSum && (
          tripExpenses.length === 0 ? (
            <View style={{ alignItems: 'center', paddingTop: 50 }}>
              <Text style={{ fontSize: 52 }}>🧾</Text>
              <Text style={{ color: T.textSec, fontSize: 16, fontWeight: '700', marginTop: 18 }}>Koi expense nahi</Text>
              <Text style={{ color: T.textDim, fontSize: 13, marginTop: 6 }}>Upar se expense add karo</Text>
            </View>
          ) : (
            tripExpenses.slice().reverse().map(exp => {
              const payer  = members.find(m => m.id === exp.payerId);
              const payerSpouse = payer?.spouseId ? members.find(m => m.id === payer.spouseId) : null;
              const pal    = FAMILY_PALETTES[payer?.ci ?? 0];

              // Per-expense breakdown
              const partsList   = exp.participants || [];
              const tp          = partsList.length;
              const pp          = tp > 0 ? exp.amount / tp : 0;
              const isExpanded  = !!expandedExps[exp.id];

              const breakdownRows = [];
              // Group active default members by family
              us.forEach(u => {
                const selectedInFamily = u.memberIds.filter(id => partsList.includes(id));
                if (selectedInFamily.length > 0) {
                  const totalShare = pp * selectedInFamily.length;
                  const isPayer = u.headId === exp.payerId;
                  const label = selectedInFamily.length === u.count ? u.label : selectedInFamily.map(id => members.find(m => m.id === id)?.name).join(' & ');
                  breakdownRows.push({
                    key: u.headId,
                    label,
                    share: totalShare,
                    isPayer,
                    pal: u.pal
                  });
                }
              });

              // Add custom members
              partsList.forEach(pid => {
                const isDefaultMember = members.some(m => m.id === pid);
                if (!isDefaultMember) {
                  const isPayer = pid === exp.payerId;
                  breakdownRows.push({
                    key: pid,
                    label: pid,
                    share: pp,
                    isPayer,
                    pal: { main: T.textSec, dim: T.border, text: T.textSec }
                  });
                }
              });

              return (
                <View key={exp.id}
                  style={{ backgroundColor: T.card, borderRadius: 16, borderWidth: 1, borderColor: T.border,
                    marginBottom: 10, overflow: 'hidden' }}>

                  {/* Header Row containing click area and standalone Delete button */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    {/* Clickable Area for name and amount */}
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => setExpandedExps(prev => ({ ...prev, [exp.id]: !prev[exp.id] }))}
                      style={{ flex: 1, padding: 16, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={{ flex: 1, marginRight: 12 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ color: T.text, fontSize: 16, fontWeight: '800' }}>{exp.name}</Text>
                          <Text style={{ color: T.textDim, fontSize: 12 }}>{isExpanded ? '▲' : '▼'}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 6 }}>
                          <Avatar initials={payer?.name[0] || '?'} pal={pal} size={20} />
                          <Text style={{ color: T.textSec, fontSize: 12, fontWeight: '600' }}>
                            {payer?.name}{payerSpouse ? ` & ${payerSpouse.name}` : ''} ne pay kiya
                          </Text>
                        </View>
                      </View>
                      <Text style={{ color: T.primary, fontSize: 19, fontWeight: '900', marginRight: 8 }}>
                        Rs {fmt(exp.amount)}
                      </Text>
                    </TouchableOpacity>

                    {/* Standalone Delete Button */}
                    <View style={{ paddingRight: 16 }}>
                      <TouchableOpacity
                        onPress={() =>
                          showAlert(
                            'Delete Expense?',
                            `"${exp.name}" delete karo?`,
                            [
                              { text: 'Nahi', style: 'cancel' },
                              { text: 'Delete', style: 'destructive',
                                onPress: () => onDeleteExpense(exp.id) },
                            ]
                          )
                        }
                        style={{ backgroundColor: T.dangerDim,
                          paddingVertical: 6, paddingHorizontal: 10, borderRadius: 20 }}>
                        <Text style={{ color: T.danger, fontSize: 12, fontWeight: '700' }}>🗑 Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Per-family breakdown */}
                  {isExpanded && (
                    <View style={{ backgroundColor: T.cardAlt, borderTopWidth: 1, borderTopColor: T.border,
                      paddingHorizontal: 16, paddingVertical: 10 }}>
                      <Text style={{ color: T.textSec, fontSize: 11, fontWeight: '700',
                        letterSpacing: 0.5, marginBottom: 8 }}>
                        {exp.splitType === 'equal' ? '👥 SAB MEI BARABAR' : '✅ CUSTOM SPLIT'}
                      </Text>
                      {breakdownRows.map((row, i) => {
                        return (
                          <View key={row.key}
                            style={{ flexDirection: 'row', justifyContent: 'space-between',
                              alignItems: 'center', paddingVertical: 5,
                              borderTopWidth: i > 0 ? 1 : 0, borderTopColor: T.border + '80' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: row.pal.main }} />
                              <Text style={{ color: T.text, fontSize: 12, fontWeight: '600' }}>{row.label}</Text>
                              {row.isPayer && (
                                <View style={{ backgroundColor: T.successDim, paddingVertical: 1,
                                  paddingHorizontal: 6, borderRadius: 10 }}>
                                  <Text style={{ color: T.success, fontSize: 10, fontWeight: '700' }}>Payer</Text>
                                </View>
                              )}
                            </View>
                            <Text style={{ color: row.isPayer ? T.success : T.danger,
                              fontSize: 13, fontWeight: '800' }}>
                              {row.isPayer ? `+Rs ${fmt(exp.amount)}` : `Rs ${fmt(row.share)}`}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })
          )
        )}
      </ScrollView>

      <AddExpenseSheet
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        members={members}
        onAdd={onAddExpense}
        showAlert={showAlert}
      />
    </View>
  );
}

// ════════════════════════════════════════════
//  TRIPS LIST SCREEN
// ════════════════════════════════════════════
function TripsList({ trips, expenses, members, onAddTrip, onDeleteTrip, onOpenTrip, showAlert }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [name,      setName]      = useState('');

  const doAdd = () => {
    if (!name.trim()) return showAlert('⚠️', 'Trip ka naam daalo');
    onAddTrip(name.trim());
    setName('');
    setSheetOpen(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      {/* ── Header ── */}
      <View style={{ backgroundColor: T.primary, paddingTop: 20, paddingBottom: 24, paddingHorizontal: 20 }}>
        <Text style={{ color: T.white, fontSize: 28, fontWeight: '900', letterSpacing: -0.5 }}>SplitApp</Text>
        <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 2 }}>Group expenses ka hisaab kitaab</Text>
      </View>

      {/* Rounded top over purple */}
      <View style={{ backgroundColor: T.bg, marginTop: -12, borderTopLeftRadius: 20, borderTopRightRadius: 20,
        flex: 1 }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 0 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <Text style={{ color: T.text, fontSize: 18, fontWeight: '800' }}>Trips</Text>
            <TouchableOpacity onPress={() => setSheetOpen(true)} activeOpacity={0.85}
              style={{ backgroundColor: T.primary, paddingVertical: 8, paddingHorizontal: 16,
                borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ color: T.white, fontSize: 18, fontWeight: '300', lineHeight: 20 }}>+</Text>
              <Text style={{ color: T.white, fontSize: 13, fontWeight: '700' }}>Nayi Trip</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 110 }}>
        {trips.length === 0 ? (
          <View style={{ alignItems: 'center', paddingTop: 70 }}>
            <View style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: T.primaryDim,
              alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <Text style={{ fontSize: 40 }}>✈️</Text>
            </View>
            <Text style={{ color: T.text, fontSize: 17, fontWeight: '800' }}>Koi trip nahi abhi</Text>
            <Text style={{ color: T.textSec, fontSize: 13, marginTop: 6, textAlign: 'center' }}>
              Upar "Nayi Trip" button dabao
            </Text>
          </View>
        ) : (
          trips.slice().reverse().map((trip, idx) => {
            const te    = expenses.filter(e => e.tripId === trip.id);
            const total = te.reduce((s, e) => s + e.amount, 0);
            const pal   = FAMILY_PALETTES[idx % FAMILY_PALETTES.length];
            return (
              <TouchableOpacity key={trip.id} onPress={() => onOpenTrip(trip.id)} activeOpacity={0.88}>
                <View style={{ backgroundColor: T.card, borderRadius: 18, borderWidth: 1,
                  borderColor: T.border, padding: 18, marginBottom: 12, flexDirection: 'row',
                  alignItems: 'center' }}>
                  {/* Color stripe */}
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: pal.dim,
                    alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
                    <Text style={{ fontSize: 22 }}>🗺️</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: T.text, fontSize: 16, fontWeight: '800' }}>{trip.name}</Text>
                    <Text style={{ color: T.textSec, fontSize: 12, marginTop: 3 }}>
                      {trip.date}  •  {te.length} expense{te.length !== 1 ? 's' : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: T.primary, fontSize: 17, fontWeight: '900' }}>
                      Rs {fmt(total)}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 12, marginTop: 6, alignItems: 'center' }}>
                      <TouchableOpacity onPress={() =>
                        showAlert('Delete Trip?', `"${trip.name}" delete karo?`, [
                          { text: 'Nahi', style: 'cancel' },
                          { text: 'Delete', style: 'destructive', onPress: () => onDeleteTrip(trip.id) },
                        ])}>
                        <Text style={{ color: T.danger, fontSize: 13 }}>🗑</Text>
                      </TouchableOpacity>
                      <Text style={{ color: T.textDim, fontSize: 20, fontWeight: '300' }}>›</Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
        </ScrollView>
      </View>

      {/* New Trip Sheet */}
      <Sheet visible={sheetOpen} onClose={() => { setSheetOpen(false); setName(''); }} title="Nayi Trip Banao">
        <Field label="TRIP KA NAAM" value={name} onChangeText={setName} placeholder="e.g. Dinner Out, Karachi Picnic..." />
        <PrimaryBtn title="✓  Trip Banao" onPress={doAdd} />
      </Sheet>
    </View>
  );
}

// ════════════════════════════════════════════
//  MEMBERS SCREEN
// ════════════════════════════════════════════
function MembersScreen({ members, onUpdate, showAlert }) {
  const us = useMemo(() => units(members), [members]);
  const [editOpen,   setEditOpen]   = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [editName,   setEditName]   = useState('');

  const openEdit = m => { setEditTarget(m); setEditName(m.name); setEditOpen(true); };
  const saveEdit = () => {
    if (!editName.trim()) return showAlert('⚠️', 'Naam daalo');
    onUpdate(members.map(m => m.id === editTarget.id ? { ...m, name: editName.trim() } : m));
    setEditOpen(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <View style={{ backgroundColor: T.primary, paddingTop: 20, paddingBottom: 24, paddingHorizontal: 20 }}>
        <Text style={{ color: T.white, fontSize: 28, fontWeight: '900', letterSpacing: -0.5 }}>Members</Text>
        <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 2 }}>
          {members.length} members  •  {us.length} families
        </Text>
      </View>

      <View style={{ backgroundColor: T.bg, marginTop: -12, borderTopLeftRadius: 20, borderTopRightRadius: 20,
        flex: 1 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 110 }}>
          {us.map(unit => (
            <View key={unit.headId}
              style={{ backgroundColor: T.card, borderRadius: 18, borderWidth: 1,
                borderColor: T.border, marginBottom: 12, overflow: 'hidden' }}>
              {/* Family colour header */}
              <View style={{ backgroundColor: unit.pal.dim, paddingVertical: 10, paddingHorizontal: 16,
                flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: unit.pal.main }} />
                <Text style={{ color: unit.pal.text, fontSize: 13, fontWeight: '800', letterSpacing: 0.3 }}>
                  {unit.label}
                </Text>
              </View>
              {/* Members */}
              {unit.memberIds.map((mid, idx) => {
                const m = members.find(mm => mm.id === mid);
                if (!m) return null;
                return (
                  <View key={mid}
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
                      paddingVertical: 12, paddingHorizontal: 16,
                      borderTopWidth: idx > 0 ? 1 : 0, borderTopColor: T.border }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Avatar initials={m.name[0]} pal={unit.pal} size={42} />
                      <View style={{ marginLeft: 12 }}>
                        <Text style={{ color: T.text, fontSize: 15, fontWeight: '700' }}>{m.name}</Text>
                        <Text style={{ color: T.textSec, fontSize: 12, marginTop: 2 }}>
                          {m.isHead ? '👑 Head' : '👰 Spouse'}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity onPress={() => openEdit(m)} activeOpacity={0.8}
                      style={{ backgroundColor: T.cardAlt, paddingVertical: 7, paddingHorizontal: 14,
                        borderRadius: 20, borderWidth: 1, borderColor: T.border }}>
                      <Text style={{ color: T.textSec, fontSize: 13, fontWeight: '600' }}>✏️ Edit</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          ))}

          <View style={{ backgroundColor: T.primaryDim, borderRadius: 16, padding: 16,
            borderWidth: 1, borderColor: T.primary + '40' }}>
            <Text style={{ color: T.primary, fontSize: 13, fontWeight: '800', marginBottom: 6 }}>ℹ️ Note</Text>
            <Text style={{ color: T.textSec, fontSize: 13, lineHeight: 20 }}>
              Payer dropdown mein sirf Head members dikhte hain. Wife automatically unke saath include hoti hai aur dono ka balance ek saath calculate hota hai.
            </Text>
          </View>
        </ScrollView>
      </View>

      <Sheet visible={editOpen} onClose={() => setEditOpen(false)} title="Naam Edit Karo">
        <Field label="NAYA NAAM" value={editName} onChangeText={setEditName} placeholder="Naam..." />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <GhostBtn title="Cancel" onPress={() => setEditOpen(false)} style={{ flex: 1 }} />
          <PrimaryBtn title="✓  Save" onPress={saveEdit} style={{ flex: 1 }} />
        </View>
      </Sheet>
    </View>
  );
}

// ════════════════════════════════════════════
//  BOTTOM NAV
// ════════════════════════════════════════════
function BottomNav({ tab, setTab }) {
  const tabs = [
    { id: 'trips',   icon: '🗺️', label: 'Trips'   },
    { id: 'members', icon: '👥', label: 'Members' },
  ];
  return (
    <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0,
      backgroundColor: T.white, borderTopWidth: 1, borderTopColor: T.border,
      flexDirection: 'row', paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 28 : 12 }}>
      {tabs.map(t => {
        const active = tab === t.id;
        return (
          <TouchableOpacity key={t.id} onPress={() => setTab(t.id)} activeOpacity={0.7}
            style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontSize: 26 }}>{t.icon}</Text>
            <Text style={{ color: active ? T.primary : T.textDim, fontSize: 11,
              fontWeight: active ? '800' : '500', marginTop: 2, letterSpacing: 0.3 }}>
              {t.label.toUpperCase()}
            </Text>
            {active && <View style={{ width: 28, height: 3, backgroundColor: T.primary,
              borderRadius: 2, marginTop: 4 }} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// Custom Alert/Confirmation modal overlay (WOW premium UI)
function CustomConfirmModal({ visible, title, message, type, onOk, onCancel }) {
  const isDelete = title.toLowerCase().includes('delete') || title.toLowerCase().includes('karo?');
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: 'rgba(26,17,64,0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <View style={{ backgroundColor: T.card, borderRadius: 24, padding: 24, width: '100%', maxWidth: 340,
          borderWidth: 1, borderColor: T.border, shadowColor: T.primary, shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.15, shadowRadius: 16, elevation: 8 }}>
          
          <Text style={{ fontSize: 36, textAlign: 'center', marginBottom: 12 }}>
            {isDelete ? '🗑️' : '⚠️'}
          </Text>
          <Text style={{ color: T.text, fontSize: 18, fontWeight: '800', textAlign: 'center', marginBottom: 8 }}>
            {title}
          </Text>
          <Text style={{ color: T.textSec, fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 24 }}>
            {message}
          </Text>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            {type === 'confirm' && (
              <TouchableOpacity onPress={onCancel} activeOpacity={0.8}
                style={{ flex: 1, paddingVertical: 12, borderRadius: 14, borderWidth: 1.5, borderColor: T.border, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: T.textSec, fontWeight: '700', fontSize: 14 }}>Nahi</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={onOk} activeOpacity={0.8}
              style={{ flex: 1, paddingVertical: 12, borderRadius: 14, backgroundColor: isDelete ? T.danger : T.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: T.white, fontWeight: '700', fontSize: 14 }}>
                {type === 'confirm' ? 'Haan' : 'Thik Hai'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ════════════════════════════════════════════
//  ROOT APP
// ════════════════════════════════════════════
export default function App() {
  const [tab,       setTab]       = useState('trips');
  const [openTripId, setOpenTripId] = useState(null);
  const [members,   setMembers]   = useState(DEFAULT_MEMBERS);
  const [trips,     setTrips]     = useState([]);
  const [expenses,  setExpenses]  = useState([]);
  const [loading,   setLoading]   = useState(true);

  // Custom alert modal config state
  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'confirm',
    onOk: null,
    onCancel: null,
  });

  useEffect(() => {
    (async () => {
      try {
        const [m, t, e] = await Promise.all([
          AsyncStorage.getItem('sa_members'),
          AsyncStorage.getItem('sa_trips'),
          AsyncStorage.getItem('sa_expenses'),
        ]);
        if (m) setMembers(JSON.parse(m));
        if (t) setTrips(JSON.parse(t));
        if (e) setExpenses(JSON.parse(e));
      } catch {}
      setLoading(false);
    })();
  }, []);

  const save = async (key, val) => { try { await AsyncStorage.setItem(key, JSON.stringify(val)); } catch {} };

  const updM = v => { setMembers(v);  save('sa_members',  v); };
  const updT = v => { setTrips(v);    save('sa_trips',    v); };
  const updE = v => { setExpenses(v); save('sa_expenses', v); };

  const addTrip = name => updT([...trips, { id: mkId(), name, date: new Date().toLocaleDateString('en-PK') }]);

  const deleteTrip = id => {
    setTrips(prev => { const v = prev.filter(t => t.id !== id); AsyncStorage.setItem('sa_trips', JSON.stringify(v)); return v; });
    setExpenses(prev => { const v = prev.filter(e => e.tripId !== id); AsyncStorage.setItem('sa_expenses', JSON.stringify(v)); return v; });
    if (openTripId === id) setOpenTripId(null);
  };

  const addExpense = exp => {
    if (!openTripId) return;
    setExpenses(prev => { const v = [...prev, { ...exp, tripId: openTripId }]; AsyncStorage.setItem('sa_expenses', JSON.stringify(v)); return v; });
  };

  const delExpense = id => {
    setExpenses(prev => { const v = prev.filter(e => e.id !== id); AsyncStorage.setItem('sa_expenses', JSON.stringify(v)); return v; });
  };

  // Trigger custom state-based confirmation popup
  const triggerAlert = (title, message, buttons) => {
    if (!buttons) {
      setAlertConfig({
        visible: true,
        title,
        message,
        type: 'alert',
        onOk: () => setAlertConfig(p => ({ ...p, visible: false })),
        onCancel: () => setAlertConfig(p => ({ ...p, visible: false })),
      });
      return;
    }
    const destBtn = buttons.find(b => b.style === 'destructive' || b.text === 'Delete');
    const cancelBtn = buttons.find(b => b.style === 'cancel' || b.text === 'Cancel' || b.text === 'Nahi');
    setAlertConfig({
      visible: true,
      title,
      message,
      type: destBtn ? 'confirm' : 'alert',
      onOk: () => {
        setAlertConfig(p => ({ ...p, visible: false }));
        destBtn?.onPress?.();
      },
      onCancel: () => {
        setAlertConfig(p => ({ ...p, visible: false }));
        cancelBtn?.onPress?.();
      }
    });
  };

  const openTrip    = trips.find(t => t.id === openTripId);
  const tripExp     = expenses.filter(e => e.tripId === openTripId);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: T.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 56 }}>⚖️</Text>
        <Text style={{ color: T.white, fontSize: 24, fontWeight: '900', marginTop: 20, letterSpacing: -0.5 }}>SplitApp</Text>
        <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 14, marginTop: 6 }}>Loading...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: T.primary }}>
      <StatusBar barStyle="light-content" backgroundColor={T.primary} />

      {/* Trip detail — no bottom nav */}
      {openTripId && openTrip ? (
        <TripDetail
          trip={openTrip}
          tripExpenses={tripExp}
          members={members}
          onBack={() => setOpenTripId(null)}
          onAddExpense={addExpense}
          onDeleteExpense={delExpense}
          showAlert={triggerAlert}
        />
      ) : (
        <View style={{ flex: 1 }}>
          {tab === 'trips'   && <TripsList trips={trips} expenses={expenses} members={members}
            onAddTrip={addTrip} onDeleteTrip={deleteTrip} onOpenTrip={setOpenTripId} showAlert={triggerAlert} />}
          {tab === 'members' && <MembersScreen members={members} onUpdate={updM} showAlert={triggerAlert} />}
          <BottomNav tab={tab} setTab={setTab} />
        </View>
      )}

      {/* Premium custom alert dialog */}
      <CustomConfirmModal
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        onOk={alertConfig.onOk}
        onCancel={alertConfig.onCancel}
      />
    </SafeAreaView>
  );
}

