import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { invoke } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { LabelEditor, LObj, objsToTemplate, templateToObjs } from '../components/LabelEditor';
import { askConfirm, notify } from '../components/Feedback';
import { SafetyNote } from '../components/SafetyNote';
import { AppVariableMap } from '../components/AppVariableMap';

import './admin-branched.css';

type AdminCategory = 'recipes' | 'plc' | 'hipot' | 'labels' | 'db' | 'system';

const BRANCHES: { key: AdminCategory; label: string; children: { key: string; label: string }[] }[] = [
  { key: 'recipes', label: 'Recetas', children: [] },
  { key: 'plc', label: 'PLC', children: [
    { key: 'plc-conn', label: 'Conexión' },
    { key: 'plc-cal', label: 'Calibración' },
    { key: 'plc-outputs', label: 'Salidas y mapeo' },
    { key: 'plc-io', label: 'Diagnóstico IO' },
    { key: 'plc-manual', label: 'Manual' },
  ]},
  { key: 'hipot', label: 'Hipot', children: [
    { key: 'hipot-conn', label: 'Conexión' },
    { key: 'hipot-cmd', label: 'Comandos' },
    { key: 'hipot-diag', label: 'Diagnóstico' },
  ]},
  { key: 'labels', label: 'Impresión', children: [
    { key: 'labels-printer', label: 'Impresora' },
    { key: 'labels-tpl', label: 'Plantillas y prueba' },
  ]},
  { key: 'db', label: 'Base de datos', children: [
    { key: 'db-local', label: 'Local' },
    { key: 'db-remote', label: 'Remota' },
    { key: 'db-sync', label: 'Sincronización' },
    { key: 'db-backup', label: 'Respaldo' },
    { key: 'db-test', label: 'Pruebas' },
  ]},
  { key: 'system', label: 'Sistema', children: [
    { key: 'sys-users', label: 'Usuarios' },
    { key: 'sys-logs', label: 'Logs' },
    { key: 'sys-update', label: 'Actualización' },
    { key: 'sys-security', label: 'Seguridad' },
    { key: 'sys-health', label: 'Salud' },
  ]},
];

function childKeyFor(category: AdminCategory): string {
  switch (category) {
    case 'recipes': return 'recipes';
    case 'plc': return 'plc-conn';
    case 'hipot': return 'hipot-conn';
    case 'labels': return 'labels-printer';
    case 'db': return 'db-local';
    case 'system': return 'sys-users';
  }
}

export function AdminPanel({ onBack, adminBatch }: { onBack: () => void; adminBatch?: string }) {
  const [category, setCategory] = useState<AdminCategory>('recipes');
  const [sub, setSub] = useState<string>(childKeyFor('recipes'));

  const active = (k: AdminCategory) => category === k;
  const childActive = (k: string) => sub === k;

  return (
    <section className="win admin" style={{ display: 'flex' }}>
      <div className="win-chrome">
        <span className="win-dots"><i></i><i></i><i></i></span>
        <span className="win-title">Administración · HiPotApp</span>
        <button className="win-close" type="button" onClick={onBack} aria-label="Cerrar">×</button>
      </div>
      <div className="win-body admin-body">
        <nav className="admin-nav branched">
          <div className="nav-title">Configuración</div>
          {BRANCHES.map(branch => (
            <div key={branch.key} className={`branch-group${active(branch.key) ? ' open' : ''}`}>
              <button
                className={`branch-parent${active(branch.key) ? ' active' : ''}`}
                data-branch
                onClick={() => {
                  setCategory(branch.key);
                  setSub(childKeyFor(branch.key));
                }}
              >
                {branch.label}
              </button>
              {branch.children.length > 0 && (
                <div className="branch-children">
                  {branch.children.map(child => (
                    <button
                      key={child.key}
                      className={`branch-child${childActive(child.key) ? ' active' : ''}`}
                      data-admin={child.key}
                      onClick={() => setSub(child.key)}
                    >
                      {child.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <main className="admin-content" id="adminContent">
          {category === 'recipes' && (
            <>
              <h2>Recetas</h2>
              <p>Modelos, componentes, rangos y parámetros Hipot.</p>
              <div className="admin-tools"><input placeholder="Buscar modelo" /><button>+ Nueva receta</button></div>
              <div className="admin-alert">Los cambios se aplican al siguiente ciclo, no durante una prueba.</div>
              <table className="table">
                <thead><tr><th>Modelo</th><th>Nombre</th><th>Hipot</th><th>Estado</th><th></th></tr></thead>
                <tbody>
                  <tr><td><b>RL-120</b></td><td>Consumos RL 120 VAC</td><td>1500 V · 5 mA · 10 s</td><td><span className="tag ok">Activa</span></td><td>Editar</td></tr>
                  <tr><td><b>RL-220</b></td><td>Consumos RL 220 VAC</td><td>1500 V · 5 mA · 10 s</td><td><span className="tag ok">Activa</span></td><td>Editar</td></tr>
                  <tr><td><b>TEST-110</b></td><td>Prueba 110 V sin Hipot</td><td><span className="tag wait">Hipot omitido</span></td><td><span className="tag ok">Activa</span></td><td>Editar</td></tr>
                </tbody>
              </table>
            </>
          )}
          {category === 'plc' && <PlcTab />}
          {sub === 'plc-cal' && <CalibrationTab adminBatch={adminBatch} />}
          {sub === 'plc-outputs' && <OutputMapTab adminBatch={adminBatch} />}
          {sub === 'plc-io' && <PlcIoTab />}
          {sub === 'plc-manual' && <ManualTab />}
          {category === 'hipot' && <HipotTab />}
          {category === 'labels' && <LabelsTab />}
          {category === 'db' && <DbTab />}
          {category === 'system' && sub === 'sys-users' && <UsersTab />}
          {category === 'system' && sub === 'sys-logs' && <LogsTab />}
          {category === 'system' && sub === 'sys-update' && <SystemTab />}
          {category === 'system' && sub === 'sys-security' && <SystemTab />}
          {category === 'system' && sub === 'sys-health' && <SystemTab />}
        </main>
      </div>
    </section>
  );
}

function UsersTab(){
  const [users,setUsers]=useState<any[]>([]);
  const [msg,setMsg]=useState('');
  const [q,setQ]=useState('');
  const [editing,setEditing]=useState<null|{id:number|null,username:string,role:'operator'|'admin',is_active:boolean}>(null);
  const [viewPerm,setViewPerm]=useState<any|null>(null);
  const load=()=>invoke<any[]>('list_users').then(setUsers).catch(()=>setUsers([]));
  useEffect(()=>{load();},[]);
  const rows=users.filter(u=>!q||u.username.includes(q.toUpperCase()));
  const doDelete=async(u:any)=>{
    if(!await askConfirm(`Borrar usuario ${u.username}?`)) return;
    try{
      const r = await invoke<string>('delete_user', { id: u.id });
      if (r !== 'deleted') throw new Error(r);
      setMsg(`Borrado ${u.username}`); load();
    }catch(e:any){ setMsg(String(e?.message??e)); }
  };
  const doSave=async()=>{
    if(!editing) return;
    if(!editing.username.trim()){ setMsg('Batch es obligatorio'); return; }
    const payload:any={username:editing.username.trim().toUpperCase(),role:editing.role,is_active:editing.is_active};
    try{
      if(editing.id){
        await invoke('user_update', { uid: editing.id, username: payload.username, role: payload.role, isActive: payload.is_active });
        setMsg('Usuario actualizado');
      }
      else {
        await invoke('add_user', { username: payload.username, password: '', role: payload.role });
        setMsg('Usuario creado - gafete listo');
      }
      setEditing(null); load();
    }catch(e:any){ setMsg(String(e?.message??e)); }
  };
  return (
    <div style={{ minWidth:0 }}>
      <h2 style={{ margin:'0 0 10px 0', fontSize:16 }}>Usuarios — solo batch + permisos</h2>
      {msg && <div className="toast-err" style={{ background: msg.startsWith('Usuario')||msg.startsWith('Borrado')?'#e6f4ea':undefined, borderColor: msg.startsWith('Usuario')?'#a8d0b4':undefined, color: msg.startsWith('Usuario')?'var(--ok)':undefined }}>{msg}</div>}
      <div className="card" style={{ marginBottom:10 }}>
        <div style={{ display:'flex', gap:8, minWidth:0, flexWrap:'wrap' }}>
          <input className="input" placeholder="Buscar batch/usuario" value={q} onChange={e=>setQ(e.target.value.toUpperCase())} style={{ flex:'1 1 200px', minWidth:0 }} />
          <button className="btn primary" style={{ flexShrink:0 }} onClick={()=>setEditing({id:null,username:q, role:'operator', is_active:true})}>+ Alta</button>
          <button className="btn" style={{ flexShrink:0 }} onClick={load}>Actualizar</button>
        </div>
      </div>
      <div className="card" style={{ overflow:'auto', minWidth:0 }}>
        <table className="grid"><thead><tr><th>Batch (usuario)</th><th>Permiso</th><th>Estado</th><th style={{ minWidth:210 }}>Acciones</th></tr></thead>
          <tbody>{rows.map((u:any)=>(
            <tr key={u.id}><td><b>{u.username}</b></td><td><span className={`pill ${u.role==='admin'?'accent':''}`} style={{ fontSize:11 }}>{u.role==='admin'?'Admin':'Operador'}</span></td><td>{u.is_active?'Activo':'Inactivo'}</td>
              <td>
                <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                  <button className="btn sm" onClick={async()=>{ try { const d=await invoke<any>('user_get', { uid: u.id }); setViewPerm(d); } catch (e:any) { setMsg(String(e?.message??e)); } }}>Ver permisos</button>
                  <button className="btn sm primary" onClick={()=>setEditing({id:u.id,username:u.username,role:u.role,is_active:u.is_active})}>Editar</button>
                  <button className="btn sm danger" onClick={()=>doDelete(u)}>Borrar</button>
                </div>
              </td></tr>
          ))}{!rows.length && <tr><td colSpan={4} style={{ textAlign:'center', color:'var(--muted)' }}>Sin usuarios</td></tr>}</tbody>
        </table>
      </div>

      {viewPerm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(20,27,38,.55)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:4000, padding:12 }} onClick={()=>setViewPerm(null)}>
          <div className="card" style={{ width:'min(420px,96vw)', minWidth:0 }} onClick={e=>e.stopPropagation()}>
            <h3 style={{ margin:'0 0 8px 0' }}>{viewPerm.username} — {viewPerm.role==='admin'?'Admin':'Operador'}</h3>
            <div style={{ fontSize:12, color: viewPerm.is_active?'var(--ok)':'var(--bad)', fontWeight:700, marginBottom:8 }}>{viewPerm.is_active?'Activo':'Inactivo'}</div>
            <div style={{ fontSize:13, fontWeight:700, marginBottom:4 }}>Permisos:</div>
            <ul style={{ margin:0, paddingLeft:18, fontSize:13, color:'var(--text-2)' }}>{(viewPerm.permissions??[]).map((p:string,i:number)=><li key={i}>{p}</li>)}</ul>
            <div style={{ display:'flex', justifyContent:'flex-end', marginTop:12 }}><button className="btn" onClick={()=>setViewPerm(null)}>Cerrar</button></div>
          </div>
        </div>
      )}

      {editing && (
        <div style={{ position:'fixed', inset:0, background:'rgba(20,27,38,.55)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:4000, padding:12 }} onClick={()=>setEditing(null)}>
          <div className="card" style={{ width:'min(420px,96vw)', minWidth:0 }} onClick={e=>e.stopPropagation()}>
            <h3 style={{ margin:'0 0 10px 0' }}>{editing.id?'Editar usuario':'Alta de usuario'}</h3>
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              <label style={{ fontSize:12, fontWeight:700, color:'var(--text-2)' }}>Batch / Usuario — gafete (mayúsculas)</label>
              <input className="input" placeholder="Ej. BATCH-001" value={editing.username} onChange={e=>setEditing({...editing,username:e.target.value.toUpperCase()})} />
              <label style={{ fontSize:12, fontWeight:700, color:'var(--text-2)' }}>Permiso</label>
              <select className="input" value={editing.role} onChange={e=>setEditing({...editing,role:e.target.value as any})}>
                <option value="operator">Operador — gafete</option>
                <option value="admin">Admin — acceso a configuración</option>
              </select>
              <div style={{ fontSize:12, color:'var(--muted)', background:'var(--surface-2)', padding:'6px 8px', borderRadius:6 }}>Todos entran con gafete (sin contraseña). El permiso define qué puede hacer.</div>
              <label style={{ display:'flex', gap:8, alignItems:'center', fontSize:13, fontWeight:600 }}>
                <input type="checkbox" checked={editing.is_active} onChange={e=>setEditing({...editing,is_active:e.target.checked})} style={{ width:18, height:18 }} /> Activo
              </label>
            </div>
            <div style={{ display:'flex', gap:8, justifyContent:'flex-end', marginTop:12, flexWrap:'wrap' }}>
              <button className="btn" onClick={()=>setEditing(null)}>Cancelar</button>
              <button className="btn primary" onClick={doSave}>{editing.id?'Guardar cambios':'Crear usuario'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const VOLTS = [110,120,208,220,240];
const COMPS = ['FAN','DOOR','FRAME','DRAIN','DEFROST','LIGHT'];
// Referencia ACW habitual para estos equipos. Es editable y no sustituye
// la norma aplicable a cada unidad.
const HIPOT_COMMON = { voltage: '1500', current: '5', time: '10' };
const HIPOT_PRESETS = [
  { label: 'Común · 1500 V · 5 mA · 10 s', voltage: '1500', current: '5', time: '10' },
  { label: 'Medio · 1000 V · 3 mA · 5 s', voltage: '1000', current: '3', time: '5' },
  { label: 'Bajo · 500 V · 1 mA · 3 s', voltage: '500', current: '1', time: '3' },
];
const HIPOT_LIMITS = { voltage: 5000, current: 20, time: 3600 };

function matrixFromDetail(detail:any){
  const m: Record<string, Record<string,{min:string,max:string,enabled:boolean}>> = {};
  const t: Record<string,{min:string,max:string}> = {};
  for(const v of VOLTS){ const vs=String(v); m[vs]={}; t[vs]={min:'',max:''}; for(const c of COMPS) m[vs][c]={min:'',max:'',enabled:false}; }
  for(const c of (detail?.components ?? [])){
    const vs = String(c.voltage).replace('VAC','');
    if(m[vs] && m[vs][c.name] !== undefined){
      m[vs][c.name]={min:String(c.min ?? ''),max:String(c.max ?? ''),enabled: !!c.enabled};
    }
  }
  for(const x of (detail?.totals ?? [])){ const vs=String(x.voltage).replace('VAC',''); if(t[vs]!==undefined) t[vs]={min:String(x.min ?? ''),max:String(x.max ?? '')}; }
  return {m,t};
}

function RecipesTab({adminBatch}:{adminBatch?:string}){
  const [list,setList]=useState<any[]>([]);
  const [q,setQ]=useState('');
  const [msg,setMsg]=useState('');
  const [editing,setEditing]=useState<null|{id:number|null,name:string,model:string,product:string,voltage:string,m:any,t:any,hipotVoltage:string,hipotCurrent:string,hipotTime:string}>(null);
  const load=()=>invoke<any[]>('list_recipes').then(setList).catch(()=>setList([]));
  useEffect(()=>{load();},[]);
  const rows=list.filter(r=>!q||r.model.includes(q));
  const openNew=()=>{
    const m:any={}; const t:any={};
    for(const v of VOLTS){ const vs=String(v); m[vs]={}; t[vs]={min:'',max:''}; for(const c of COMPS) m[vs][c]={min:'',max:'',enabled:false}; }
    setEditing({id:null,name:'',model:q||'',product:'',voltage:'120',m,t,
      hipotVoltage:HIPOT_COMMON.voltage,
      hipotCurrent:HIPOT_COMMON.current,
      hipotTime:HIPOT_COMMON.time});
  };
  const openEdit=async(r:any)=>{
    const d=await invoke<any>('get_recipe_by_model', { model: r.model });
    const {m,t}=matrixFromDetail(d);
    const compVoltages = (d?.components ?? [])
      .map((c:any)=>String(c.voltage).replace('VAC',''))
      .filter((v:string)=>VOLTS.map(String).includes(v));
    let voltage = compVoltages[0] ?? '120';
    if (!compVoltages.length) {
      let raw = d?.voltage_levels;
      if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch {} }
      const first = Array.isArray(raw) ? raw[0] : raw;
      const n = Number(String(first ?? '').replace(/[^0-9.]/g,''));
      if (Number.isFinite(n) && VOLTS.map(String).includes(String(n))) voltage = String(n);
    }
    setEditing({id:d.id,name:d.name,model:d.model,product:d.product||'',voltage,m,t,
      hipotVoltage:d.hipot_voltage!=null?String(d.hipot_voltage):'',
      hipotCurrent:d.hipot_current_max!=null?String(d.hipot_current_max):'',
      hipotTime:d.hipot_time!=null?String(d.hipot_time):'10'});
  };
  const doDelete=async(r:any)=>{
    if(!await askConfirm(`Borrar receta ${r.model} — ${r.name}?`)) return;
    await invoke('delete_recipe', { id: r.id }); setMsg(`Borrada ${r.model}`); load();
  };
  const doDup=async(r:any)=>{
    const model=`${r.model}-COPIA`;
    if(!await askConfirm(`Crear copia de ${r.model} como ${model}?`)) return;
    await invoke('duplicate_recipe', { id: r.id, newModel: model.toUpperCase() }); setMsg(`Duplicada como ${model.toUpperCase()}`); load();
  };
  const doSave=async()=>{
    if(!editing) return;
    if(!editing.model.trim()||!editing.name.trim()){ setMsg('Modelo y nombre son obligatorios'); return; }
    const vs = editing.voltage;
    if(!VOLTS.map(String).includes(vs)){ setMsg('Voltaje de receta inválido'); return; }
    const components:any[]=[]; const totals:any[]=[];
    for(const c of COMPS){
      const cell=editing.m[vs][c];
      if(cell.enabled){
        if(cell.min===''||cell.max===''){ setMsg(`${c} ${vs}V: complete MIN y MAX`); return; }
        const mn=parseFloat(cell.min), mx=parseFloat(cell.max);
        if(isNaN(mn)||isNaN(mx)||mn>=mx){ setMsg(`${c} ${vs}V: MIN debe ser < MAX`); return; }
        components.push({name:c,voltage:vs,enabled:true,min:mn,max:mx});
      }
    }
    const tv=editing.t[vs];
    if(tv.min!==''||tv.max!==''){
      const mn=parseFloat(tv.min), mx=parseFloat(tv.max);
      if(isNaN(mn)||isNaN(mx)||mn>=mx){ setMsg(`TOTAL ${vs}V: MIN < MAX`); return; }
      totals.push({voltage:vs,min:mn,max:mx});
    }
    const parseNum = (raw: string) => raw.trim() === '' ? null : Number(raw);
    const hipotVoltage = parseNum(editing.hipotVoltage);
    const hipotCurrent = parseNum(editing.hipotCurrent);
    let hipotTime = editing.hipotTime.trim() === '' ? 10 : Number(editing.hipotTime);
    if (!Number.isFinite(hipotTime) || hipotTime <= 0) hipotTime = 10;
    if ([hipotVoltage, hipotCurrent, hipotTime].some(v => v !== null && !Number.isFinite(v))) {
      setMsg('Parámetros Hipot inválidos'); return;
    }
    if (hipotVoltage !== null && (hipotVoltage <= 0 || hipotVoltage > HIPOT_LIMITS.voltage)) {
      setMsg(`Voltaje Hipot fuera de rango: 1–${HIPOT_LIMITS.voltage} V`); return;
    }
    if (hipotCurrent !== null && (hipotCurrent <= 0 || hipotCurrent > HIPOT_LIMITS.current)) {
      setMsg(`Límite de corriente fuera de rango: 0.01–${HIPOT_LIMITS.current} mA`); return;
    }
    if (hipotTime > HIPOT_LIMITS.time) {
      setMsg(`Tiempo Hipot fuera de rango: máximo ${HIPOT_LIMITS.time} s`); return;
    }
    const body:any={name:editing.name.trim(),model:editing.model.trim().toUpperCase(),type:'current_consumption',product:editing.product||'',voltage_levels:JSON.stringify([vs]),components,totals,modified_by:(adminBatch||'').toUpperCase()||'ADMIN'};
    try{
      if(editing.id) {
        const r = await invoke<string>('update_recipe', { id: editing.id, name: body.name, model: body.model, type: body.type, product: body.product, voltageLevels: body.voltage_levels, components: body.components, totals: body.totals, modifiedBy: body.modified_by, hipotVoltage, hipotCurrentMax: hipotCurrent, hipotTime });
        if (r !== 'updated') throw new Error(r);
      } else {
        const id = await invoke<number>('create_recipe', { name: body.name, model: body.model, type: body.type, product: body.product, voltageLevels: body.voltage_levels, components: body.components, totals: body.totals, modifiedBy: body.modified_by, hipotVoltage, hipotCurrentMax: hipotCurrent, hipotTime });
        if (id < 0) throw new Error('No se pudo crear la receta. Verifique que el modelo no exista.');
      }
      setEditing(null); setMsg(editing.id?'Receta actualizada':'Receta creada'); load();
    }catch(err:any){ setMsg(String(err?.message ?? err)); }
  };
  const restoreDefaults = async () => {
    if (!await askConfirm('¿Restaurar las 4 recetas de fábrica (RL-120, RL-208, RL-220, RL-240)? Se actualizan si ya existen; la receta RL antigua se reemplaza si no tiene historial. Otras recetas no se borran.')) return;
    try {
      const r = await invoke<any>('recipes_restore_defaults');
      if (!r?.ok) throw new Error(r?.error || 'Error al restaurar');
      setMsg(`Recetas de fábrica: ${r.inserted ?? 0} nuevas, ${r.updated ?? 0} actualizadas`);
      load();
    } catch (e: any) { setMsg(String(e?.message ?? e)); }
  };
  const createTest110 = async () => {
    if (!await askConfirm('¿Crear receta TEST-110 de 110 V, todos los componentes y SIN Hipot?')) return;
    const components = COMPS.map(name => ({ name, voltage: '110', enabled: true, min: 0.01, max: 50 }));
    const totals = [{ voltage: '110', min: 0.01, max: 50 }];
    try {
      const id = await invoke<number>('create_recipe', {
        name: 'PRUEBA 110V SIN HIPOT',
        model: 'TEST-110',
        type: 'current_consumption',
        product: 'TEST',
        voltageLevels: JSON.stringify(['110']),
        components,
        totals,
        modifiedBy: (adminBatch || 'ADMIN').toUpperCase() || 'ADMIN',
        hipotVoltage: null,
        hipotCurrentMax: null,
        hipotTime: 10,
      });
      if (id < 0) throw new Error('No se pudo crear TEST-110; puede existir ya.');
      setMsg('Receta TEST-110 creada: 110 V, sin Hipot, todos los componentes');
      load();
    } catch (e: any) { setMsg(String(e?.message ?? e)); }
  };
  const editVoltage = editing?.voltage ?? '120';
  return (
    <div style={{ minWidth:0 }}>
      <h2 style={{ margin:'0 0 10px 0', fontSize:16 }}>Recetas — altas / bajas / cambios</h2>
      {msg && <div className="toast-err" style={{ background: msg.startsWith('Receta')||msg.startsWith('Duplicada')||msg.startsWith('Borrada')?'#e6f4ea':undefined, borderColor: msg.startsWith('Receta')?'#a8d0b4':undefined, color: msg.startsWith('Receta')?'var(--ok)':undefined }}>{msg}</div>}
      <div className="card" style={{ marginBottom:10 }}>
        <div style={{ display:'flex', gap:8, minWidth:0, flexWrap:'wrap' }}>
          <input className="input" placeholder="Buscar modelo" value={q} onChange={e=>setQ(e.target.value.toUpperCase())} style={{ flex:'1 1 200px', minWidth:0 }} />
          <button className="btn primary" style={{ flexShrink:0 }} onClick={openNew}>+ Alta</button>
          <button className="btn" style={{ flexShrink:0 }} onClick={load}>Actualizar</button>
          <button className="btn" style={{ flexShrink:0 }} onClick={restoreDefaults}>Restaurar fábrica</button>
        </div>
      </div>
      <div className="card" style={{ overflow:'auto', minWidth:0 }}>
        <table className="grid"><thead><tr><th>Modelo</th><th>Nombre</th><th>Hipot</th><th>Guardado</th><th style={{ minWidth:220 }}>Acciones</th></tr></thead>
          <tbody>{rows.map(r=>(
            <tr key={r.id}><td><b>{r.model}</b></td><td>{r.name}</td><td className="mono" style={{ fontSize:12 }}>{(r.hipot_voltage ?? 0) > 0 && (r.hipot_current_max ?? 0) > 0 ? <>{`${r.hipot_voltage} V`} · {`${r.hipot_current_max} mA`} · {`${r.hipot_time ?? 10} s`}</> : <span className="pill warn">Hipot sin configurar</span>}</td><td style={{ fontSize:11, color:'var(--muted)' }}>{r.modified_by?`${r.modified_by} · `:''}{r.updated_at?new Date(r.updated_at).toLocaleString('es-MX'):(r.created_at?new Date(r.created_at).toLocaleString('es-MX'):'—')}</td>
              <td>
                <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                  <button className="btn sm primary" onClick={()=>openEdit(r)}>Editar</button>
                  <button className="btn sm" onClick={()=>doDup(r)}>Duplicar</button>
                  <button className="btn sm danger" onClick={()=>doDelete(r)}>Borrar</button>
                </div>
              </td></tr>
          ))}{!rows.length && <tr><td colSpan={5} style={{ textAlign:'center', color:'var(--muted)' }}>Sin recetas — use + Alta</td></tr>}</tbody>
        </table>
      </div>

      {editing && (
        <div style={{ position:'fixed', inset:0, background:'rgba(20,27,38,.55)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:4000, padding:12 }} onClick={()=>setEditing(null)}>
          <div className="card" style={{ width:'min(1180px,96vw)', maxHeight:'92vh', overflow:'auto', minWidth:0 }} onClick={e=>e.stopPropagation()}>
            <h3 style={{ margin:'0 0 10px 0' }}>{editing.id?'Editar receta':'Alta de receta'} — una receta por fila (modelo + voltaje)</h3>
            <div style={{ display:'flex', gap:8, minWidth:0, flexWrap:'wrap', marginBottom:6 }}>
              <input className="input" placeholder="Modelo único (ej. RL-120)" value={editing.model} onChange={e=>setEditing({...editing,model:e.target.value.toUpperCase()})} style={{ flex:'1 1 160px' }} />
              <input className="input" placeholder="Nombre (ej. CONSUMOS RL 120VAC)" value={editing.name} onChange={e=>setEditing({...editing,name:e.target.value})} style={{ flex:'2 1 260px' }} />
              <input className="input" placeholder="Producto (opcional)" value={editing.product} onChange={e=>setEditing({...editing,product:e.target.value})} style={{ flex:'1 1 160px' }} />
              <div className="field" style={{ flex:'0 1 170px' }}>
                <label>Voltaje de la receta (VAC)</label>
                <select className="input" value={editing.voltage} onChange={e=>setEditing({...editing,voltage:e.target.value})}>
                  {VOLTS.map(v=><option key={v} value={String(v)}>{v} VAC</option>)}
                </select>
              </div>
            </div>
            <div style={{ fontSize:11, color:'var(--muted)', marginBottom:10 }}>
              Cada receta es una fila del Excel: un modelo + un voltaje. Recetas de fábrica: <b>RL-120, RL-208, RL-220, RL-240</b>.
            </div>

            <div style={{ overflow:'auto', border:'1px solid var(--line)', borderRadius:8 }}>
              <table className="grid" style={{ minWidth:980, fontSize:12 }}>
                <thead>
                  <tr><th style={{ minWidth:60, background:'var(--text)', color:'#fff' }}>V</th>{COMPS.map(c=><th key={c} colSpan={3} style={{ textAlign:'center', background:'var(--text)', color:'#fff', minWidth:138 }}>{c}</th>)}<th colSpan={2} style={{ textAlign:'center', background:'var(--accent)', color:'#fff', minWidth:138 }}>TOTAL</th></tr>
                  <tr><th style={{ background:'var(--surface-2)' }}></th>{COMPS.map(c=><React.Fragment key={c}><th style={{ background:'var(--surface-2)', fontSize:11 }}>MIN</th><th style={{ background:'var(--surface-2)', fontSize:11 }}>MAX</th><th style={{ background:'#fdf1d0', fontSize:11, minWidth:36 }}></th></React.Fragment>)}<th style={{ background:'#fdf1d0', fontSize:11 }}>MIN</th><th style={{ background:'#fdf1d0', fontSize:11 }}>MAX</th></tr>
                </thead>
                <tbody>
                  <tr key={editVoltage}>
                    <td style={{ fontWeight:800, background:'#f8fafc', textAlign:'center' }}>{editVoltage}</td>
                    {COMPS.map(c=>{
                      const cell=editing.m[editVoltage][c];
                      return <React.Fragment key={c}>
                        <td style={{ padding:3 }}><input inputMode="decimal" disabled={!cell.enabled} value={cell.min} onChange={e=>setEditing({ ...editing, m:{...editing.m,[editVoltage]:{...editing.m[editVoltage],[c]:{...cell,min:e.target.value}}} })} placeholder="—" style={{ width:56, height:30, border:`1px solid ${cell.enabled?'var(--accent)':'var(--line)'}`, borderRadius:6, textAlign:'center', fontSize:12, background: cell.enabled?'#fff':'var(--surface-2)' }} /></td>
                        <td style={{ padding:3 }}><input inputMode="decimal" disabled={!cell.enabled} value={cell.max} onChange={e=>setEditing({ ...editing, m:{...editing.m,[editVoltage]:{...editing.m[editVoltage],[c]:{...cell,max:e.target.value}}} })} placeholder="—" style={{ width:56, height:30, border:`1px solid ${cell.enabled?'var(--accent)':'var(--line)'}`, borderRadius:6, textAlign:'center', fontSize:12, background: cell.enabled?'#fff':'var(--surface-2)' }} /></td>
                        <td style={{ padding:3, textAlign:'center' }}><input type="checkbox" checked={cell.enabled} onChange={e=>setEditing({...editing,m:{...editing.m,[editVoltage]:{...editing.m[editVoltage],[c]:{...cell,enabled:e.target.checked}}}})} style={{ width:18, height:18 }} title="Activar/desactivar este componente" /></td>
                      </React.Fragment>;
                    })}
                    <td style={{ padding:3 }}><input inputMode="decimal" value={editing.t[editVoltage].min} onChange={e=>setEditing({...editing,t:{...editing.t,[editVoltage]:{...editing.t[editVoltage],min:e.target.value}}})} placeholder="—" style={{ width:56, height:30, border:'1px solid var(--line)', borderRadius:6, textAlign:'center', fontSize:12 }} /></td>
                    <td style={{ padding:3 }}><input inputMode="decimal" value={editing.t[editVoltage].max} onChange={e=>setEditing({...editing,t:{...editing.t,[editVoltage]:{...editing.t[editVoltage],max:e.target.value}}})} placeholder="—" style={{ width:56, height:30, border:'1px solid var(--line)', borderRadius:6, textAlign:'center', fontSize:12 }} /></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="card" style={{ marginTop: 10, background: 'var(--surface-2)' }}>
              <h3 style={{ fontSize: 14, marginBottom: 8 }}>Parámetros Hipot</h3>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>Valores comunes:</span>
                {HIPOT_PRESETS.map(p => (
                  <button
                    key={p.label}
                    className="btn sm"
                    onClick={() => setEditing({ ...editing, hipotVoltage: p.voltage, hipotCurrent: p.current, hipotTime: p.time })}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="row" style={{ alignItems: 'flex-end', gap: 10 }}>
                <div className="field" style={{ flex: '1 1 140px' }}>
                  <label>Voltaje de prueba (V)</label>
                  <input className="input" type="text" inputMode="decimal" placeholder="Ej. 1500"
                    value={editing.hipotVoltage}
                    onChange={e => setEditing({ ...editing, hipotVoltage: e.target.value })} />
                </div>
                <div className="field" style={{ flex: '1 1 160px' }}>
                  <label>Límite de corriente (mA, ACW)</label>
                  <input className="input" type="text" inputMode="decimal" placeholder="Ej. 5"
                    value={editing.hipotCurrent}
                    onChange={e => setEditing({ ...editing, hipotCurrent: e.target.value })} />
                </div>
                <div className="field" style={{ flex: '1 1 140px' }}>
                  <label>Tiempo de prueba / Dwell (s)</label>
                  <input className="input" type="text" inputMode="decimal" placeholder="Ej. 10"
                    value={editing.hipotTime}
                    onChange={e => setEditing({ ...editing, hipotTime: e.target.value })} />
                </div>
              </div>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
                Valores de referencia editables; confirme la norma de la unidad antes de guardar.
                Se usan para crear el paso <b>ACW</b> del 3865 con <code>ADD</code> antes de cada <code>TEST</code>.
                Vacío o 0 = el ciclo Hipot falla por falta de configuración. El límite de corriente va en <b>mA</b>
                (rango ACW del 3865: 0–20 mA).
              </div>
            </div>

            <div style={{ fontSize:11, color:'var(--muted)', marginTop:6 }}>Marque  para incluir ese componente en ese voltaje. Desmarcado = esa parte no se prueba.</div>
            <div style={{ fontSize:11, color:'var(--muted)', marginTop:2 }}>
              PLC: el máximo de corriente elige el canal <b>A</b> (≤1 A), <b>B</b> (≤10 A) o <b>C</b> (&gt;10 A).
              Voltajes 110/120 V usan la salida de 110 VAC; 208/220/240 V usan 220 VAC.
            </div>
            <div style={{ fontSize:11, color:'var(--muted)' }}>Se guarda con fecha/hora y usuario: <b>{(adminBatch||'ADMIN').toUpperCase()}</b></div>
            <div style={{ display:'flex', gap:8, marginTop:12, flexWrap:'wrap', justifyContent:'flex-end' }}>
              <button className="btn" onClick={()=>setEditing(null)}>Cancelar</button>
              <button className="btn primary" onClick={doSave}>{editing.id?'Guardar cambios':'Crear receta'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PlcTab() {
  const [st, setSt] = useState<any>(null);
  const [cfg, setCfg] = useState<{ ip: string; rack: number; slot: number }>({
    ip: '192.168.1.10',
    rack: 0,
    slot: 1,
  });
  const [enabled, setEnabled] = useState(false);
  const [tags, setTags] = useState<any[]>([]);
  const [writeVals, setWriteVals] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState('');

  const loadConfig = () => {
    invoke<any>('plc_config_get')
      .then((res: any) => { if (res) setCfg(res); })
      .catch(() => {});
    invoke<any>('get_config')
      .then((c: any) => setEnabled(c?.plc_enabled === '1'))
      .catch(() => {});
  };

  const loadTags = () => {
    invoke<any>('plc_tags_list')
      .then(setTags)
      .catch(() => setTags([]));
  };

  const seedBridgeTags = async () => {
    if (!await askConfirm('¿Cargar variables BYTE del PLC puente DB100? Se reemplazan las variables automáticas viejas DB100_*_* tipo WORD.')) return;
    const legacyNames = new Set([
      'DB100_IB0_IB1', 'DB100_IB2_IB3', 'DB100_QB0_QB1', 'DB100_QB2_QB3',
    ]);
    const bridgeTags = [
      { name: 'DB100_IB0', db: 100, offset: 0, type: 'BYTE', bit: 0 },
      { name: 'DB100_IB1', db: 100, offset: 1, type: 'BYTE', bit: 0 },
      { name: 'DB100_IB2', db: 100, offset: 2, type: 'BYTE', bit: 0 },
      { name: 'DB100_IB3', db: 100, offset: 3, type: 'BYTE', bit: 0 },
      { name: 'DB100_QB0', db: 100, offset: 4, type: 'BYTE', bit: 0 },
      { name: 'DB100_QB1', db: 100, offset: 5, type: 'BYTE', bit: 0 },
      { name: 'DB100_QB2', db: 100, offset: 6, type: 'BYTE', bit: 0 },
      { name: 'DB100_QB3', db: 100, offset: 7, type: 'BYTE', bit: 0 },
      { name: 'DB100_IW100', db: 100, offset: 8, type: 'INT', bit: 0 },
      { name: 'DB100_IW102', db: 100, offset: 10, type: 'INT', bit: 0 },
      { name: 'DB100_IW104', db: 100, offset: 12, type: 'INT', bit: 0 },
      { name: 'DB100_IW106', db: 100, offset: 14, type: 'INT', bit: 0 },
      { name: 'DB100_ESTOP', db: 100, offset: 0, type: 'BOOL', bit: 0 },
    ];
    const existing = new Set(tags.map((t: any) => String(t.name)));
    let added = 0;
    try {
      for (const t of tags) {
        if (legacyNames.has(String(t.name))) {
          await invoke('plc_tags_delete', { id: t.id });
        }
      }
      for (const t of bridgeTags) {
        if (existing.has(t.name)) continue;
        await invoke('plc_tags_add', {
          name: t.name,
          dbNumber: t.db,
          offset: t.offset,
          dataType: t.type,
          bit: t.bit,
        });
        existing.add(t.name);
        added++;
      }
      setMsg(added ? `Variables DB100 BYTE agregadas: ${added}` : 'Las variables DB100 ya existen');
      loadTags();
    } catch (e: any) {
      setMsg(`Error al agregar variables DB100: ${String(e?.message ?? e)}`);
    }
  };

  useEffect(() => {
    loadConfig();
    loadTags();
    const interval = setInterval(loadTags, 2500);
    return () => clearInterval(interval);
  }, []);

  const saveConfig = async () => {
    try {
      const r = await invoke<string>('plc_config_set', { ip: cfg.ip, rack: cfg.rack, slot: cfg.slot });
      if (r !== 'saved') throw new Error(r);
      const r2 = await invoke<string>('set_config', { values: { plc_enabled: enabled ? '1' : '0' } });
      if (r2 !== 'saved') throw new Error(r2);
      setMsg(enabled ? 'PLC guardado y habilitado' : 'PLC guardado (deshabilitado)');
      invoke<any>('plc_status_info').then(setSt).catch(() => {});
    } catch (e: any) {
      setMsg(`Error al guardar: ${String(e?.message ?? e)}`);
    }
  };

  const doWrite = async (tag: any) => {
    const valStr = writeVals[tag.id];
    if (valStr === undefined || valStr === '') {
      setMsg(`Ingrese un valor para escribir en ${tag.name}`);
      return;
    }
    try {
      const r = await invoke<string>('plc_tag_write_by_id', { tagId: tag.id, value: valStr });
      if (r !== 'OK') throw new Error(r);
      setMsg(`Escrito exitosamente en ${tag.name}: ${valStr}`);
      setWriteVals({ ...writeVals, [tag.id]: '' });
      loadTags();
    } catch (e: any) {
      setMsg(`Error al escribir en ${tag.name}: ${String(e?.message ?? e)}`);
    }
  };

  const doDeleteTag = async (tag: any) => {
    if (!await askConfirm(`¿Eliminar variable ${tag.name}?`)) return;
    try {
      const r = await invoke<string>('plc_tags_delete', { id: tag.id });
      if (r !== 'deleted') throw new Error(r);
      setMsg(`Variable ${tag.name} eliminada`);
      loadTags();
    } catch (e: any) {
      setMsg(`Error al eliminar: ${String(e?.message ?? e)}`);
    }
  };

  const testConnection = async () => {
    setMsg('');
    try {
      const r = await invoke<any>('plc_probe');
      setSt(r);
      setMsg(r?.connected ? 'Conexión PLC correcta' : (r?.error || 'PLC no conectado'));
    } catch (e: any) {
      setMsg(`Error al probar PLC: ${String(e?.message ?? e)}`);
    }
  };

  return (
    <div style={{ minWidth: 0 }}>
      <h2 className="page-title" style={{ marginBottom: 14 }}>PLC Siemens S7-1200 — Red, Lectura en Vivo y Escritura</h2>
      {msg && (
        <div className="toast-err" style={{ background: msg.startsWith('Configuración') || msg.startsWith('Escrito') || msg.startsWith('Variable') ? '#e6f4ea' : undefined, borderColor: msg.startsWith('Configuración') || msg.startsWith('Escrito') ? '#a8d0b4' : undefined, color: msg.startsWith('Configuración') || msg.startsWith('Escrito') ? 'var(--ok)' : undefined }}>
          {msg}
        </div>
      )}

      {/* Configuración de Red PLC */}
      <div className="card" style={{ marginBottom: 12 }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Parámetros de Conexión de Red</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>IP del PLC</label>
            <input className="input" placeholder="192.168.1.10" value={cfg.ip} onChange={e => setCfg({ ...cfg, ip: e.target.value })} style={{ width: 140 }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>Rack</label>
            <input className="input" type="number" inputMode="numeric" value={cfg.rack} onChange={e => setCfg({ ...cfg, rack: parseInt(e.target.value) || 0 })} style={{ width: 64 }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>Slot</label>
            <input className="input" type="number" inputMode="numeric" value={cfg.slot} onChange={e => setCfg({ ...cfg, slot: parseInt(e.target.value) || 1 })} style={{ width: 64 }} />
          </div>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 16, fontWeight: 600 }}>
            <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} style={{ width: 18, height: 18 }} />
            Habilitar PLC
          </label>
          <div style={{ display: 'flex', gap: 6, marginTop: 16 }}>
            <button className="btn primary" onClick={saveConfig}>Guardar Red PLC</button>
            <button className="btn" onClick={testConnection}>Probar Conexión</button>
          </div>
        </div>
        {st && (
          <div className="card" style={{ marginTop: 10, background: st.connected ? '#e6f4ea' : '#fef2f2', borderColor: st.connected ? '#a8d0b4' : '#fecaca' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className={`dot ${st.connected ? 'ok' : 'bad'}`} />
              <b>{st.connected ? 'PLC conectado' : st.enabled === false ? 'PLC deshabilitado' : 'PLC no conectado'}</b>
              <span className="mono" style={{ fontSize: 12 }}>{st.ip}{st.rack != null ? ` · Rack ${st.rack} · Slot ${st.slot}` : ''}</span>
            </div>
            {st.connected && (
              <div style={{ fontSize: 12, marginTop: 6 }}>
                {st.enabled === false
                  ? 'La IP responde. Marca “Habilitar PLC” y guarda para usarlo en las pruebas.'
                  : 'La IP responde correctamente.'}
              </div>
            )}
            {!st.connected && st.error && <div style={{ fontSize: 12, marginTop: 6, color: 'var(--bad)' }}>{st.error}</div>}
            <details style={{ marginTop: 6 }}>
              <summary style={{ cursor: 'pointer', fontSize: 11, color: 'var(--muted)' }}>Detalles técnicos</summary>
              <pre style={{ fontSize: 11, margin: '6px 0 0 0', background: 'var(--surface-2)', padding: 8, borderRadius: 6, overflow: 'auto' }}>{JSON.stringify(st, null, 2)}</pre>
            </details>
          </div>
        )}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8 }}>
          Si está deshabilitado, la app no intentará conectarse al PLC ni bloqueará la interfaz. Habilítelo después de verificar la IP con “Probar Conexión”.
        </div>
      </div>

      {/* Tabla de Variables PLC */}
      <div className="card" style={{ overflow: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h3 style={{ margin: 0, fontSize: 14 }}>Variables Configuradas (Lectura y Escritura por Renglón)</h3>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn sm" onClick={seedBridgeTags}>Cargar DB100</button>
            <button className="btn sm" onClick={loadTags}>Actualizar valores</button>
          </div>
        </div>

        {tags.length > 0 && tags.every((t: any) => t.online !== true) && (
          <div className="alert warn" style={{ marginBottom: 8, fontSize: 12 }}>
            Ninguna variable respondió. Revise que el DB exista, no sea optimizado y que
            Offset/Tipo correspondan al PLC. En el PLC puente, el mapa real es DB100.
          </div>
        )}

        <table className="grid">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>DB</th>
              <th>Offset</th>
              <th>Tipo</th>
              <th>Online</th>
              <th>Valor Leído (En vivo)</th>
              <th style={{ minWidth: 200 }}>Escribir Valor</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {tags.map((t: any) => (
              <tr key={t.id}>
                <td><b>{t.name}</b></td>
                <td>DB{t.db}</td>
                <td>{t.offset}</td>
                <td><span className="pill" style={{ fontSize: 12 }}>{t.type}</span></td>
                <td>
                  <span className={`pill ${t.online ? 'on' : 'off'}`} style={{ fontSize: 11 }}>
                    {t.online ? 'En línea' : 'Sin lectura'}
                  </span>
                </td>
                <td>
                  <span style={{ fontWeight: 800, color: '#0f172a', background: '#e2e8f0', padding: '4px 8px', borderRadius: 4, fontFamily: 'monospace' }}>
                    {t.value !== null && t.value !== undefined ? String(t.value) : '—'}
                  </span>
                  {!t.online && t.error && (
                    <div title={String(t.error)} style={{ fontSize: 10, color: 'var(--bad)', marginTop: 3, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {String(t.error)}
                    </div>
                  )}
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input sm"
                      inputMode="decimal"
                      placeholder="Nuevo valor"
                      value={writeVals[t.id] ?? ''}
                      onChange={e => setWriteVals({ ...writeVals, [t.id]: e.target.value })}
                      style={{ flex: 1, minWidth: 80 }}
                    />
                    <button className="btn sm primary" onClick={() => doWrite(t)}>Escribir</button>
                  </div>
                </td>
                <td>
                  <button className="btn sm danger" onClick={() => doDeleteTag(t)}>Borrar</button>
                </td>
              </tr>
            ))}
            {!tags.length && (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                  No hay variables de PLC configuradas. Agregue una abajo.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <TagForm onDone={loadTags} />
      </div>
    </div>
  );
}

function TagForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ name: '', db: '1', offset: '0', type: 'REAL', bit: '0' });
  const submit = async () => {
    if (!f.name.trim()) return;
    await invoke('plc_tags_add', {
      name: f.name.toUpperCase().trim(),
      dbNumber: parseInt(f.db) || 1,
      offset: parseInt(f.offset) || 0,
      dataType: f.type,
      bit: parseInt(f.bit) || 0,
    });
    setF({ name: '', db: '1', offset: '0', type: 'REAL', bit: '0' });
    onDone();
  };
  return (
    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
      <h4 style={{ margin: '0 0 8px 0', fontSize: 13 }}>+ Agregar Nueva Variable</h4>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
        <input className="input" placeholder="Nombre (ej. MODO_PRUEBA)" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} style={{ flex: '2 1 140px' }} />
        <input className="input" placeholder="DB (ej. 1)" value={f.db} onChange={e => setF({ ...f, db: e.target.value })} style={{ flex: '1 1 60px' }} />
        <input className="input" placeholder="Offset" value={f.offset} onChange={e => setF({ ...f, offset: e.target.value })} style={{ flex: '1 1 70px' }} />
        <select className="input" value={f.type} onChange={e => setF({ ...f, type: e.target.value })} style={{ flex: '1 1 90px' }}>
          <option value="REAL">REAL (Float)</option>
          <option value="WORD">WORD / INT</option>
          <option value="BYTE">BYTE</option>
          <option value="BOOL">BOOL</option>
        </select>
        <button className="btn primary" onClick={submit}>Agregar Variable</button>
      </div>
    </div>
  );
}

function MappingTab({ adminBatch }: { adminBatch?: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <h2 style={{ margin: '0 0 10px 0', fontSize: 16 }}>Mapeo app ↔ PLC / Hipot</h2>
      <div className="card">
        <AppVariableMap editable adminBatch={adminBatch} />
      </div>
    </div>
  );
}

type CalChannel = {
  enabled: boolean;
  raw_low: number;
  eng_low: number;
  raw_high: number;
  eng_high: number;
  low_set: boolean;
  high_set: boolean;
  unit: string;
};

type CalData = {
  channels: Record<string, CalChannel>;
  version?: string | number;
  updated_at?: string;
  updated_by?: string;
  all_valid?: boolean;
};

const CAL_CHANNELS = [
  { key: 'IA1', label: 'Amplificador 1', hint: '0–1 A', unit: 'A', full: 1 },
  { key: 'IA2', label: 'Amplificador 2', hint: '0–10 A', unit: 'A', full: 10 },
  { key: 'IA3', label: 'Amplificador 3', hint: '0–20 A', unit: 'A', full: 20 },
  { key: 'IA4', label: 'Voltaje de línea', hint: '0–220 V', unit: 'V', full: 220 },
] as const;

const ADC_FULL_SCALE = 27648;

function defaultCalChannel(key: string): CalChannel {
  const meta = CAL_CHANNELS.find(c => c.key === key);
  return {
    enabled: false,
    raw_low: 0,
    eng_low: 0,
    raw_high: ADC_FULL_SCALE,
    eng_high: meta?.full ?? 0,
    low_set: false,
    high_set: false,
    unit: meta?.unit ?? '',
  };
}

function normalizeCal(data: CalData | null): CalData {
  const channels: Record<string, CalChannel> = {};
  for (const meta of CAL_CHANNELS) {
    const src = data?.channels?.[meta.key];
    channels[meta.key] = src
      ? {
          enabled: !!src.enabled,
          raw_low: Number(src.raw_low) || 0,
          eng_low: Number(src.eng_low) || 0,
          raw_high: Number(src.raw_high) || ADC_FULL_SCALE,
          eng_high: Number(src.eng_high) || 0,
          low_set: !!src.low_set,
          high_set: !!src.high_set,
          unit: src.unit || meta.unit,
        }
      : defaultCalChannel(meta.key);
  }
  return {
    channels,
    version: data?.version ?? '0',
    updated_at: data?.updated_at ?? '',
    updated_by: data?.updated_by ?? '',
    all_valid: !!data?.all_valid,
  };
}

function CalibrationTab({ adminBatch }: { adminBatch?: string }) {
  const [cal, setCal] = useState<CalData>(() => normalizeCal(null));
  const [io, setIo] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const r = await invoke<CalData>('calibration_get');
      setCal(normalizeCal(r));
    } catch (e: any) {
      setMsg(`Error al cargar calibración: ${String(e?.message ?? e)}`);
    }
  };

  useEffect(() => {
    load();
    let stopped = false;
    let busyPoll = false;
    const tick = async () => {
      if (busyPoll) return;
      busyPoll = true;
      try {
        const r = await invoke<any>('plc_io_status');
        if (!stopped) setIo(r);
      } catch {
        // Se conserva la última lectura; el usuario ve el estado anterior.
      }
      busyPoll = false;
    };
    tick();
    const id = window.setInterval(tick, 1200);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, []);

  const rawAt = (key: string): number | null => {
    const idx = CAL_CHANNELS.findIndex(c => c.key === key);
    const arr = io?.raw_analog;
    return idx >= 0 && Array.isArray(arr) && typeof arr[idx] === 'number' ? arr[idx] : null;
  };

  const engAt = (key: string): number | null => {
    const value = io?.analog?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };

  const setCh = (key: string, patch: Partial<CalChannel>) => {
    setCal(prev => ({
      ...prev,
      channels: { ...prev.channels, [key]: { ...prev.channels[key], ...patch } },
    }));
  };

  const numField = (key: string, field: keyof CalChannel, value: string) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    const patch: Partial<CalChannel> = { [field]: n } as Partial<CalChannel>;
    if (field === 'raw_low') patch.low_set = true;
    if (field === 'raw_high') patch.high_set = true;
    setCh(key, patch);
  };

  const capture = (key: string, which: 'low' | 'high') => {
    const raw = rawAt(key);
    if (raw === null) {
      setMsg('PLC sin lectura. Verifique conexión y habilite el PLC.');
      return;
    }
    setCh(key, which === 'low'
      ? { raw_low: raw, enabled: true, low_set: true }
      : { raw_high: raw, enabled: true, high_set: true });
    setMsg(`Crudo capturado en ${key}: ${raw}`);
  };

  const applyStandard = async () => {
    if (!await askConfirm('¿Cargar los valores estándar S7-1200 en los 4 canales? Se reemplazan los puntos actuales del formulario; no se guarda hasta pulsar Guardar calibración.')) return;
    setCal(prev => {
      const channels = { ...prev.channels };
      for (const meta of CAL_CHANNELS) {
        channels[meta.key] = {
          ...channels[meta.key],
          raw_low: 0,
          eng_low: 0,
          raw_high: ADC_FULL_SCALE,
          eng_high: meta.full,
          unit: meta.unit,
          enabled: true,
          low_set: true,
          high_set: true,
        };
      }
      return { ...prev, channels };
    });
    setMsg('Valores estándar aplicados: crudo 0–27648. Son nominales de banco; guarde y ajuste con la señal real.');
  };

  const save = async () => {
    setBusy(true);
    setMsg('');
    try {
      const r = await invoke<string>('calibration_save', {
        payload: { channels: cal.channels },
        user: adminBatch || 'ADMIN',
      });
      if (r !== 'saved') throw new Error(r);
      await load();
      setMsg('Calibración guardada y versionada.');
    } catch (e: any) {
      setMsg(`No se guardó: ${String(e?.message ?? e)}`);
    }
    setBusy(false);
  };

  return (
    <div style={{ minWidth: 0 }}>
      <h2 className="page-title" style={{ marginBottom: 14 }}>Calibración de canales analógicos</h2>
      {msg && <div className="toast-err" style={{ marginBottom: 10 }}>{msg}</div>}

      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`dot ${io?.connected ? 'ok' : 'bad'}`} />
          <b>{io?.connected ? 'PLC conectado' : 'PLC sin lectura'}</b>
          <span className="mono" style={{ fontSize: 12 }}>DB100 · IW100/102/104/106</span>
          <span className="spacer" />
          <button className="btn sm" onClick={applyStandard}>Valores estándar S7-1200</button>
          <span className="pill">Versión {String(cal.version ?? '0')}</span>
          {cal.updated_at && <span style={{ fontSize: 12, color: 'var(--muted)' }}>Actualizada {cal.updated_at} por {cal.updated_by || 'ADMIN'}</span>}
        </div>
        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--muted)' }}>
          Aplique una señal conocida, espere a que el crudo se estabilice y use <b>Tomar crudo actual</b>.
          Repita con un segundo punto para cada canal. Un canal sin calibrar se muestra como <b>sin calibrar</b> y
          el motor de secuencia no iniciará hasta que IA1–IA4 estén calibrados.
          Si el módulo entrega 4–20 mA, el punto bajo debe ser el crudo de 4 mA, no 0.
        </div>
        {!cal.all_valid && (
          <div style={{ marginTop: 8, color: 'var(--bad)', fontWeight: 700, fontSize: 12 }}>
            Hay canales sin calibrar. La secuencia eléctrica permanecerá bloqueada.
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 12 }}>
        {CAL_CHANNELS.map(meta => {
          const ch = cal.channels[meta.key];
          const raw = rawAt(meta.key);
          const eng = engAt(meta.key);
          const valid = ch.enabled && ch.low_set && ch.high_set && ch.raw_high > ch.raw_low && ch.eng_high !== ch.eng_low;
          return (
            <div className="card" key={meta.key} style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <b style={{ fontSize: 15 }}>{meta.key}</b>
                <span style={{ color: 'var(--muted)', fontSize: 12 }}>{meta.label} · {meta.hint}</span>
                <span className="spacer" />
                <span className={`pill ${valid ? 'on' : 'off'}`}>{valid ? 'Calibrado' : 'Sin calibrar'}</span>
              </div>

              <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 6 }}>
                Estándar S7-1200: crudo 0–27648 = 0–{meta.full} {meta.unit}. Ajuste el punto real si el módulo usa 4–20 mA.
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                <div className="live-metric"><span>Crudo en vivo</span><b className="mono">{raw === null ? '—' : raw}</b></div>
                <div className="live-metric"><span>Valor calibrado</span><b className="mono">{eng === null ? 'sin calibrar' : `${eng.toFixed(3)} ${meta.unit}`}</b></div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 4 }}>Punto bajo</div>
                  <label style={{ fontSize: 11, color: 'var(--muted)' }}>Crudo</label>
                  <input className="input" type="number" inputMode="numeric" value={ch.raw_low}
                    onChange={e => numField(meta.key, 'raw_low', e.target.value)} style={{ width: '100%' }} />
                  <label style={{ fontSize: 11, color: 'var(--muted)' }}>Valor esperado ({meta.unit})</label>
                  <input className="input" type="number" inputMode="decimal" value={ch.eng_low}
                    onChange={e => numField(meta.key, 'eng_low', e.target.value)} style={{ width: '100%' }} />
                  <button className="btn" style={{ marginTop: 6, width: '100%' }} onClick={() => capture(meta.key, 'low')} disabled={raw === null}>
                    Tomar crudo actual
                  </button>
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 4 }}>Punto alto</div>
                  <label style={{ fontSize: 11, color: 'var(--muted)' }}>Crudo</label>
                  <input className="input" type="number" inputMode="numeric" value={ch.raw_high}
                    onChange={e => numField(meta.key, 'raw_high', e.target.value)} style={{ width: '100%' }} />
                  <label style={{ fontSize: 11, color: 'var(--muted)' }}>Valor esperado ({meta.unit})</label>
                  <input className="input" type="number" inputMode="decimal" value={ch.eng_high}
                    onChange={e => numField(meta.key, 'eng_high', e.target.value)} style={{ width: '100%' }} />
                  <button className="btn" style={{ marginTop: 6, width: '100%' }} onClick={() => capture(meta.key, 'high')} disabled={raw === null}>
                    Tomar crudo actual
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
                <button className="btn" onClick={() => setCh(meta.key, { enabled: !ch.enabled })}>
                  {ch.enabled ? 'Desactivar canal' : 'Activar canal'}
                </button>
                <span style={{ fontSize: 11, color: valid ? 'var(--ok)' : 'var(--bad)' }}>
                  {valid
                    ? `Ganancia ${((ch.eng_high - ch.eng_low) / (ch.raw_high - ch.raw_low)).toPrecision(3)} ${meta.unit}/crudo`
                    : 'Complete dos puntos válidos'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
        <button className="btn primary" onClick={save} disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar calibración'}
        </button>
        <button className="btn" onClick={load} disabled={busy}>Recargar</button>
      </div>
    </div>
  );
}

type OutputMapData = {
  outputs: Record<string, string>;
  version?: string | number;
  updated_at?: string;
  updated_by?: string;
  valid?: boolean;
  logical_outputs?: { key: string; label: string; default: string }[];
};

const Q_OPTIONS = Array.from({ length: 4 }, (_, byte) =>
  Array.from({ length: 8 }, (_, bit) => `Q${byte}.${bit}`),
).flat();

const FALLBACK_LOGICAL_OUTPUTS = [
  { key: 'KM2_120', label: 'KM2 · 120 V', default: 'Q0.0' },
  { key: 'KM1_220', label: 'KM1 · 220 V', default: 'Q0.1' },
  { key: 'RANGE_20A', label: 'K2/A4 · rango 0–20 A', default: 'Q0.2' },
  { key: 'RANGE_1A', label: 'K8/A2 · rango 0–1 A', default: 'Q0.3' },
  { key: 'RANGE_10A', label: 'K9/A3 · rango 0–10 A', default: 'Q0.4' },
  { key: 'FAN', label: 'FAN', default: 'Q0.5' },
  { key: 'LIGHT', label: 'LIGHT', default: 'Q0.6' },
  { key: 'FRAME', label: 'FRAME', default: 'Q0.7' },
  { key: 'DOOR', label: 'DOOR', default: 'Q1.0' },
  { key: 'DRAIN', label: 'DRAIN', default: 'Q1.1' },
  { key: 'HEATERS', label: 'HEATERS / DEFROST', default: 'Q2.0' },
];

function OutputMapTab({ adminBatch }: { adminBatch?: string }) {
  const [map, setMap] = useState<OutputMapData | null>(null);
  const [msg, setMsg] = useState('');
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const r = await invoke<OutputMapData>('output_map_get');
      const logical = r.logical_outputs?.length ? r.logical_outputs : FALLBACK_LOGICAL_OUTPUTS;
      const outputs: Record<string, string> = {};
      for (const item of logical) {
        outputs[item.key] = r.outputs?.[item.key] || item.default;
      }
      setMap({ ...r, outputs, logical_outputs: logical });
    } catch (e: any) {
      setMsg(`Error al cargar mapa: ${String(e?.message ?? e)}`);
    }
  };

  useEffect(() => {
    load();
    const tick = async () => {
      try {
        setRunning(await invoke<boolean>('test_running'));
      } catch {
        // Si no se puede leer, se conserva el estado anterior.
      }
    };
    tick();
    const id = window.setInterval(tick, 1200);
    return () => window.clearInterval(id);
  }, []);

  const setOutput = (key: string, q: string) => {
    setMap(prev => prev ? { ...prev, outputs: { ...prev.outputs, [key]: q } } : prev);
  };

  const counts: Record<string, string[]> = {};
  if (map) {
    for (const [key, q] of Object.entries(map.outputs)) {
      counts[q] = [...(counts[q] || []), key];
    }
  }
  const duplicates = Object.entries(counts).filter(([, keys]) => keys.length > 1);

  const restoreDefaults = () => {
    if (!map) return;
    const outputs: Record<string, string> = {};
    for (const item of map.logical_outputs?.length ? map.logical_outputs : FALLBACK_LOGICAL_OUTPUTS) {
      outputs[item.key] = item.default;
    }
    setMap({ ...map, outputs });
    setMsg('Valores actuales precargados. Guarde para aplicarlos.');
  };

  const save = async () => {
    if (!map) return;
    setBusy(true);
    setMsg('');
    try {
      const r = await invoke<string>('output_map_save', {
        payload: { outputs: map.outputs },
        user: adminBatch || 'ADMIN',
      });
      if (r !== 'saved') throw new Error(r);
      await load();
      setMsg('Mapa de salidas guardado y versionado.');
    } catch (e: any) {
      setMsg(`No se guardó: ${String(e?.message ?? e)}`);
    }
    setBusy(false);
  };

  const logical = map?.logical_outputs?.length ? map.logical_outputs : FALLBACK_LOGICAL_OUTPUTS;

  return (
    <div style={{ minWidth: 0 }}>
      <h2 className="page-title" style={{ marginBottom: 14 }}>Mapa de salidas lógicas ↔ PLC</h2>
      {msg && <div className="toast-err" style={{ marginBottom: 10 }}>{msg}</div>}

      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`dot ${running ? 'bad' : 'ok'}`} />
          <b>{running ? 'Secuencia en curso' : 'Secuencia detenida'}</b>
          <span className="spacer" />
          <span className="pill">Versión {String(map?.version ?? '0')}</span>
          {map?.updated_at && <span style={{ fontSize: 12, color: 'var(--muted)' }}>Actualizado {map.updated_at} por {map.updated_by || 'ADMIN'}</span>}
        </div>
        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--muted)' }}>
          Cada salida lógica se traduce al bit Q configurado. No se permiten bits duplicados.
          El mapa solo se puede editar con la secuencia detenida; el siguiente ciclo usa la nueva versión.
          Si una salida queda sin mapear, la secuencia no inicia.
        </div>
        {running && (
          <div style={{ marginTop: 8, color: 'var(--bad)', fontWeight: 700, fontSize: 12 }}>
            Hay una secuencia en curso. Espere a que termine o deténgala antes de editar.
          </div>
        )}
        {duplicates.length > 0 && (
          <div style={{ marginTop: 8, color: 'var(--bad)', fontWeight: 700, fontSize: 12 }}>
            Bits duplicados: {duplicates.map(([q, keys]) => `${q} (${keys.join(', ')})`).join(' · ')}
          </div>
        )}
      </div>

      <div className="card">
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left', fontSize: 12, color: 'var(--muted)' }}>
              <th style={{ padding: '6px 8px' }}>Salida lógica</th>
              <th style={{ padding: '6px 8px' }}>Uso</th>
              <th style={{ padding: '6px 8px' }}>Bit PLC</th>
            </tr>
          </thead>
          <tbody>
            {logical.map(item => {
              const value = map?.outputs?.[item.key] ?? item.default;
              const duplicated = (counts[value] || []).length > 1;
              return (
                <tr key={item.key} style={{ borderTop: '1px solid var(--line)' }}>
                  <td className="mono" style={{ padding: '7px 8px', fontWeight: 700 }}>{item.key}</td>
                  <td style={{ padding: '7px 8px', fontSize: 12 }}>{item.label}</td>
                  <td style={{ padding: '7px 8px' }}>
                    <select
                      className="input"
                      value={value}
                      disabled={running || busy}
                      onChange={e => setOutput(item.key, e.target.value)}
                      style={{ width: 110, borderColor: duplicated ? 'var(--bad)' : undefined }}
                    >
                      {!Q_OPTIONS.includes(value) && <option value={value}>{value}</option>}
                      {Q_OPTIONS.map(q => <option key={q} value={q}>{q}</option>)}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
        <button className="btn primary" onClick={save} disabled={runtimeBlocked(running, busy, duplicates.length)}>
          {busy ? 'Guardando…' : 'Guardar mapa'}
        </button>
        <button className="btn" onClick={restoreDefaults} disabled={running || busy}>Restaurar valores actuales</button>
        <button className="btn" onClick={load} disabled={busy}>Recargar</button>
      </div>
    </div>
  );
}

function runtimeBlocked(running: boolean, busy: boolean, duplicates: number): boolean {
  return running || busy || duplicates > 0;
}

function HipotTab() {
  const [st, setSt] = useState<any>(null);
  const [cfg, setCfg] = useState<{ port: string; baud: number }>({
    port: 'COM3', baud: 38400,
  });
  const [ports, setPorts] = useState<string[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [cmd, setCmd] = useState('*IDN?');
  const [resp, setResp] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [logs, setLogs] = useState<any[]>([]);
  const loadLogs = () => invoke<any[]>('list_logs', { category: 'HIPOT', level: '', q: '', limit: 30 })
    .then(setLogs).catch(() => setLogs([]));

  useEffect(() => {
    invoke<any>('hipot_config_get').then(c => c && setCfg(c)).catch(() => {});
    invoke<string[]>('hipot_list_ports').then(p => setPorts(p || [])).catch(() => {});
    invoke<any>('get_config').then(c => setEnabled(c?.hipot_enabled === '1')).catch(() => {});
    loadLogs();
    const id = window.setInterval(loadLogs, 3000);
    return () => window.clearInterval(id);
  }, []);

  const save = async () => {
    try {
      const r = await invoke<string>('hipot_config_set', { port: cfg.port, baud: cfg.baud });
      if (r !== 'saved') throw new Error(r);
      const r2 = await invoke<string>('set_config', { values: { hipot_enabled: enabled ? '1' : '0' } });
      if (r2 !== 'saved') throw new Error(r2);
      setMsg(enabled ? 'Configuración Hipot guardada y habilitada' : 'Configuración Hipot guardada (deshabilitada)');
      invoke<any>('hipot_status').then(setSt).catch(() => {});
    } catch (e: any) { setMsg(String(e?.message ?? e)); }
  };

  const send = async () => {
    try { setResp(await invoke<any>('hipot_command', { command: cmd })); }
    catch (e: any) { setResp({ error: String(e?.message ?? e) }); }
    finally { loadLogs(); }
  };

  const sendCmd = async (c: string) => {
    setCmd(c);
    try { setResp(await invoke<any>('hipot_command', { command: c })); }
    catch (e: any) { setResp({ error: String(e?.message ?? e) }); }
    finally { loadLogs(); }
  };

  return (
    <div style={{ minWidth: 0 }}>
      <h2 className="page-title" style={{ marginBottom: 14 }}>Hipot 3865 - USB/RS-232</h2>
      <SafetyNote compact />
      {msg && <div className="toast-err" style={{ background: msg.startsWith('Configuración') ? '#e6f4ea' : undefined, borderColor: msg.startsWith('Configuración') ? '#a8d0b4' : undefined, color: msg.startsWith('Configuración') ? 'var(--ok)' : undefined }}>{msg}</div>}

      <div className="card" style={{ marginBottom: 10 }}>
        <h3 style={{ margin: '0 0 8px 0', fontSize: 14 }}>Puerto serie</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>Puerto</label>
            <select className="input" value={cfg.port} onChange={e => setCfg({ ...cfg, port: e.target.value })} style={{ width: 140 }}>
              {ports.map(p => <option key={p} value={p}>{p}</option>)}
              {!ports.includes(cfg.port) && <option value={cfg.port}>{cfg.port}</option>}
            </select>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>Baudios</label>
            <input className="input" type="number" inputMode="numeric" value={cfg.baud} onChange={e => setCfg({ ...cfg, baud: parseInt(e.target.value) || 38400 })} style={{ width: 100 }} />
          </div>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 16, fontWeight: 600 }}>
            <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} style={{ width: 18, height: 18 }} />
            Habilitar Hipot
          </label>
          <div style={{ display: 'flex', gap: 6, marginTop: 16, flexWrap: 'wrap' }}>
            <button className="btn primary" onClick={save}>Guardar</button>
            <button className="btn" onClick={() => { invoke<any>('hipot_probe').then(setSt).catch(() => {}); loadLogs(); }}>Probar Hipot</button>
            <button className="btn" onClick={() => invoke('hipot_close').catch(() => {})}>Cerrar puerto</button>
            <button className="btn" onClick={async () => {
              const c = await invoke<any>('get_config').catch(() => ({}));
              const ip = c?.printer_ip || '';
              const port = parseInt(c?.printer_port || '9100', 10);
              const name = c?.printer_name || 'Zebra ZT231';
              const r = await invoke<string>('print_test_zebra', { printerIp: ip, printerPort: port, printerName: name });
              notify(r, r === 'OK' ? 'ok' : 'error');
            }}>Probar Zebra</button>
          </div>
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8 }}>
          3865: 38400 baud, 8N1, sin handshaking. Terminador LF. Respuesta ACK/NAK.
          Comandos reales: <code>*IDN?</code>, <code>TD?</code>, <code>TEST</code>, <code>RESET</code>, <code>FL</code>, <code>ADD</code>.
        </div>
        {st && <pre style={{ marginTop: 8, fontSize: 12, background: 'var(--surface-2)', padding: 8, borderRadius: 6, overflow: 'auto' }}>{JSON.stringify(st, null, 2)}</pre>}
      </div>

      <div className="card">
        <h3>Comando manual</h3>
        <div className="row" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
          {['*IDN?', 'TD?', 'LF?', 'ST?', 'TEST', 'RESET'].map(c => (
            <button key={c} className="btn sm" onClick={() => sendCmd(c)}>{c}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, minWidth: 0 }}>
          <input className="input" value={cmd} onChange={e => setCmd(e.target.value.toUpperCase())} style={{ flex: 1, minWidth: 0 }} />
          <button className="btn primary" style={{ flexShrink: 0 }} onClick={send}>Enviar</button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
          <b>TEST</b> inicia alto voltaje. <b>RESET</b> detiene/aborta. El comando manual no reemplaza la secuencia automática.
        </div>
        {resp && <pre style={{ marginTop: 8, fontSize: 12, background: 'var(--surface-2)', padding: 8, borderRadius: 6, overflow: 'auto' }}>{JSON.stringify(resp, null, 2)}</pre>}
      </div>

      <div className="card" style={{ marginTop: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>Últimos comandos Hipot</h3>
          <button className="btn sm" onClick={loadLogs}>Actualizar</button>
        </div>
        <div className="table-wrap" style={{ maxHeight: 260 }}>
          <table className="grid">
            <thead><tr><th>Hora</th><th>Acción</th><th>Enviado</th><th>Recibido</th><th>Error</th></tr></thead>
            <tbody>
              {logs.map((l: any) => (
                <tr key={l.id}>
                  <td className="mono" style={{ whiteSpace: 'nowrap' }}>{(l.ts || '').slice(11, 19)}</td>
                  <td>{l.action}</td>
                  <td className="mono" style={{ maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.value_sent || '—'}</td>
                  <td className="mono" style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.value_received || '—'}</td>
                  <td style={{ color: 'var(--bad)' }}>{l.error_message || ''}</td>
                </tr>
              ))}
              {!logs.length && <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)' }}>Sin comandos registrados</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="page-sub" style={{ marginTop: 6 }}>También en Logs → categoría HIPOT.</div>
      </div>
    </div>
  );
}

function DbTab() {
  const [cfg, setCfg] = useState<any>(null);
  const [log, setLog] = useState('');
  const [syncs, setSyncs] = useState<any[]>([]);
  const load = () => { invoke<any>('get_config').then(setCfg).catch(() => setCfg(null)); invoke<any[]>('sync_log_list', { limit: 20 }).then(setSyncs).catch(() => setSyncs([])); };
  useEffect(() => { load(); }, []);
  return (
    <div style={{ minWidth: 0 }}>
      <h2 className="page-title" style={{ marginBottom: 14 }}>Base de datos</h2>
      <div className="card" style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={async () => {
            try {
              const driver = 'ODBC Driver 17 for SQL Server';
              const server = cfg.sql_server || '';
              if (!server.trim()) { setLog('Servidor remoto no configurado. La app sigue en modo local.'); return; }
              const db = cfg.sql_database || 'HiPotDB_Central';
              const user = cfg.sql_user || '';
              const pwd = cfg.sql_password || '';
              const connStr = user ? `Driver={${driver}};Server=${server};Database=${db};Uid=${user};Pwd=${pwd};` : `Driver={${driver}};Server=${server};Database=${db};Trusted_Connection=yes;`;
              const r = await invoke<string>('sync_pending', { remoteConnStr: connStr });
              setLog(r); load();
            } catch (e: any) { setLog(String(e?.message || e)); }
          }}>Sincronizar ahora</button>
          <button className="btn" onClick={() => invoke<any>('app_health').then(r => setLog(JSON.stringify(r, null, 2))).catch(e => setLog(String(e?.message || e)))}>Consultar estado</button>
        </div>
        {log && <pre style={{ marginTop: 8, fontSize: 12, background: 'var(--surface-2)', padding: 8, borderRadius: 6, overflow: 'auto' }}>{log}</pre>}
        <details style={{ marginTop: 8 }}><summary style={{ cursor: 'pointer', fontSize: 13 }}>Config actual</summary><pre style={{ fontSize: 12, background: 'var(--surface-2)', padding: 8, borderRadius: 6, overflow: 'auto' }}>{JSON.stringify(cfg, null, 2)}</pre></details>
      </div>
      <div className="card" style={{ overflow: 'auto' }}>
        <h3>Sync log</h3>
        <table className="grid"><thead><tr><th>#</th><th>Dirección</th><th>Tabla</th><th>N</th><th>Estado</th></tr></thead>
          <tbody>{syncs.map((s: any) => <tr key={s.id}><td>{s.id}</td><td>{s.dir}</td><td>{s.table}</td><td>{s.n}</td><td>{s.status}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

function LabelsTab() {
  const [list, setList] = useState<any[]>([]);
  const [selId, setSelId] = useState<number | null>(null);
  const [name, setName] = useState('Nueva plantilla');
  const [isDef, setIsDef] = useState(false);
  const [objs, setObjs] = useState<LObj[] | null>(null);
  const [msg, setMsg] = useState('');
  const [key, setKey] = useState(0);
  const [printer, setPrinter] = useState({ ip: '', port: '9100', name: 'Zebra ZT231' });
  const load = () => invoke<any[]>('template_list').then(setList).catch(() => setList([]));
  useEffect(() => {
    load();
    invoke<any>('get_config')
      .then(c => setPrinter({
        ip: c?.printer_ip || '',
        port: c?.printer_port || '9100',
        name: c?.printer_name || 'Zebra ZT231',
      }))
      .catch(() => {});
  }, []);
  const savePrinter = async () => {
    try {
      const r = await invoke<string>('set_config', {
        values: {
          printer_ip: printer.ip.trim(),
          printer_port: String(printer.port || '9100').trim(),
          printer_name: printer.name.trim() || 'Zebra ZT231',
          printer_model: 'Zebra ZT231',
        },
      });
      if (r !== 'saved') throw new Error(r);
      setMsg('Impresora guardada');
    } catch (e: any) {
      setMsg(`Error al guardar impresora: ${String(e?.message ?? e)}`);
    }
  };
  const testPrinter = async () => {
    try {
      const r = await invoke<string>('print_test_zebra', {
        printerIp: printer.ip.trim(),
        printerPort: Number(printer.port) || 9100,
        printerName: printer.name.trim() || 'Zebra ZT231',
      });
      if (r !== 'OK') throw new Error(r);
      setMsg('Prueba enviada a la Zebra');
    } catch (e: any) {
      setMsg(`Error de impresión: ${String(e?.message ?? e)}`);
    }
  };
  const openNew = () => { setSelId(null); setObjs(null); setName('Nueva plantilla'); setIsDef(false); setKey(k => k + 1); };
  const openTpl = async (id: number) => {
    try {
      const t = await invoke<any>('template_get', { tid: id });
      setSelId(id); setName(t.name); setIsDef(!!t.is_default);
      setObjs(templateToObjs(t.canvas_data || '{"objects":[]}')); setKey(k => k + 1);
    } catch (e: any) { setMsg(String(e?.message ?? e)); }
  };
  const save = async (o: LObj[]) => {
    const canvas = objsToTemplate(o);
    try {
      if (selId) {
        await invoke('template_update', {
          tid: selId, name, widthMm: 100, heightMm: 60,
          canvasData: canvas, isDefault: isDef,
        });
      } else {
        const id = await invoke<number>('template_create', {
          name, widthMm: 100, heightMm: 60,
          canvasData: canvas, isDefault: isDef,
        });
        setSelId(id);
      }
      setMsg('Plantilla guardada'); load();
    } catch (e: any) { setMsg(String(e?.message ?? e)); }
  };
  return (
    <div style={{ minWidth: 0 }}>
      <h2 className="page-title" style={{ marginBottom: 14 }}>Etiquetas Zebra</h2>
      {msg && <div className="toast-err" style={{ background: msg.startsWith('Plantilla') || msg.startsWith('Impresora') || msg.startsWith('Prueba') ? '#e6f4ea' : undefined, borderColor: msg.startsWith('Plantilla') || msg.startsWith('Impresora') || msg.startsWith('Prueba') ? '#a8d0b4' : undefined, color: msg.startsWith('Plantilla') || msg.startsWith('Impresora') || msg.startsWith('Prueba') ? 'var(--ok)' : undefined }}>{msg}</div>}
      <div className="card" style={{ marginBottom: 10 }}>
        <h3 style={{ margin: '0 0 8px 0', fontSize: 14 }}>Impresora Zebra ZT231 · Ethernet</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: '1 1 170px' }}>
            <label>IP</label>
            <input className="input" value={printer.ip} placeholder="192.168.1.15"
              onChange={e => setPrinter({ ...printer, ip: e.target.value })} />
          </div>
          <div className="field" style={{ flex: '0 1 110px' }}>
            <label>Puerto</label>
            <input className="input" inputMode="numeric" value={printer.port} placeholder="9100"
              onChange={e => setPrinter({ ...printer, port: e.target.value })} />
          </div>
          <div className="field" style={{ flex: '1 1 190px' }}>
            <label>Nombre Windows</label>
            <input className="input" value={printer.name}
              onChange={e => setPrinter({ ...printer, name: e.target.value })} />
          </div>
          <button className="btn primary" onClick={savePrinter}>Guardar impresora</button>
          <button className="btn" onClick={testPrinter}>Probar impresión</button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8 }}>
          Para ZPL directo use el puerto <b>9100</b>. Si la impresora está en <b>emulación PDF</b>,
          cambie la emulación a ZPL o la etiqueta no saldrá. El puerto 6101 no es el puerto raw estándar.
          <br />
          Modo actual: <b>{printer.ip.trim() ? `red ${printer.ip.trim()}:${printer.port || 9100}` : `Windows ${printer.name.trim() || 'Zebra ZT231'}`}</b>.
          {!printer.ip.trim() && ' Si no aparece una impresora Windows con ese nombre, configure la IP de la Zebra.'}
        </div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
          <select className="input" style={{ maxWidth: 260, flex: '1 1 200px' }} value={selId ?? ''} onChange={e => e.target.value ? openTpl(+e.target.value) : openNew()}>
            <option value="">— Nueva —</option>{list.map((t: any) => <option key={t.id} value={t.id}>{t.name}{t.is_default ? ' · default' : ''}</option>)}
          </select>
          <input className="input" style={{ maxWidth: 240, flex: '1 1 180px' }} value={name} onChange={e => setName(e.target.value)} />
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600, fontSize: 13, flexShrink: 0 }}>
            <input type="checkbox" checked={isDef} onChange={e => setIsDef(e.target.checked)} style={{ width: 18, height: 18 }} /> Default
          </label>
          {selId && <button className="btn danger sm" style={{ flexShrink: 0 }} onClick={() => invoke('template_delete', { tid: selId }).then(() => { openNew(); load(); }).catch((e:any) => setMsg(String(e?.message ?? e)))}>Eliminar</button>}
        </div>
      </div>
      <LabelEditor key={key} initial={objs ?? undefined} onSave={save} />
    </div>
  );
}

function LogsTab() {
  const [logs, setLogs] = useState<any[]>([]);
  const [cat, setCat] = useState('');
  const [level, setLevel] = useState('');
  const [q, setQ] = useState('');
  const load = () => invoke<any>('list_logs', { category: cat, level, q, limit: 200 }).then(setLogs).catch(() => setLogs([]));
  useEffect(() => { load(); }, []);
  return (
    <div style={{ minWidth: 0 }}>
      <h2 className="page-title" style={{ marginBottom: 14 }}>Logs</h2>
      <div className="card" style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
          <select className="input" style={{ maxWidth: 150, flex: '1 1 130px' }} value={cat} onChange={e => setCat(e.target.value)}><option value="">Todas CAT</option>{['UI','PLC','HIPOT','DB','SYNC','BARCODE','SYSTEM'].map(c => <option key={c} value={c}>{c}</option>)}</select>
          <select className="input" style={{ maxWidth: 130, flex: '1 1 110px' }} value={level} onChange={e => setLevel(e.target.value)}><option value="">Todos</option>{['DEBUG','INFO','WARN','ERROR'].map(c => <option key={c} value={c}>{c}</option>)}</select>
          <input className="input" placeholder="Buscar…" value={q} onChange={e => setQ(e.target.value)} style={{ flex: '1 1 160px', minWidth: 0 }} />
          <button className="btn primary" style={{ flexShrink: 0 }} onClick={load}>Buscar</button>
          <button className="btn" style={{ flexShrink: 0 }} onClick={async () => {
            if (!await askConfirm('¿Eliminar logs con más de 30 días y conservar solo los últimos 5000?')) return;
            try {
              const r = await invoke<any>('logs_prune', { days: 30, keep: 5000 });
              notify(`Logs restantes: ${r.remaining ?? '?'}`);
              load();
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Limpiar antiguos</button>
        </div>
      </div>
      <div className="card" style={{ maxHeight: 420, overflow: 'auto', fontSize: 12, minWidth: 0 }}>
        {logs.map(l => (
          <div key={l.id} style={{ borderBottom: '1px solid #e8edf3', padding: '6px 0', minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <b>#{l.id}</b>
              <span style={{ color: 'var(--muted)' }}>{l.ts}</span>
              <span className={`pill ${l.level === 'ERROR' ? 'off' : l.level === 'WARN' ? 'accent' : ''}`} style={{ fontSize: 12 }}>{l.level}</span>
              <span className="pill" style={{ fontSize: 12 }}>{l.cat}</span>
              <b>{l.action}</b>
              {l.execution_id && <span style={{ fontSize: 12, color: 'var(--muted)' }}>Exec #{l.execution_id}</span>}
              {l.duration_ms != null && <span style={{ fontSize: 12, color: 'var(--muted)' }}>{l.duration_ms}ms</span>}
              {l.success === 0 && <span className="pill off" style={{ fontSize: 12 }}>FAIL</span>}
            </div>
            {l.detail && <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 2, wordBreak: 'break-word' }}>{l.detail}</div>}
            {(l.value_sent || l.value_received) && (
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2, fontFamily: 'monospace' }}>
                {l.value_sent && <span>Enviado: {l.value_sent} </span>}
                {l.value_received && <span>Recibido: {l.value_received}</span>}
              </div>
            )}
            {l.error_message && <div style={{ fontSize: 12, color: 'var(--bad)', marginTop: 2 }}>{l.error_message}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function SystemTab() {
  const [msg, setMsg] = useState('');
  const [impLog, setImpLog] = useState<any[]>([]);
  const [mode, setMode] = useState('overwrite');
  const [hold, setHold] = useState('10');
  const [holdMsg, setHoldMsg] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState('');
  const [plcStatus, setPlcStatus] = useState<any>(null);
  const [hipotStatus, setHipotStatus] = useState<any>(null);
  const [cfg, setCfg] = useState<any>({});
  const [localDbCfg, setLocalDbCfg] = useState<any>({ use_sqlite: '0', server: '.\\SQLEXPRESS', name: 'HiPotDB', user: '', password: '' });
  const [tableNames, setTableNames] = useState<string[]>([]);
  const [previewStatus, setPreviewStatus] = useState<'GOOD' | 'BAD' | null>(null);
  const [kbMode, setKbMode] = useState(() => localStorage.getItem('keyboard_mode') || 'integrated');
  const [contrast, setContrast] = useState(() => localStorage.getItem('contrast_mode') === '1');
  const [estopInput, setEstopInput] = useState('I0.0');
  const [estopNc, setEstopNc] = useState('1');
  const [estopSource, setEstopSource] = useState('DB');
  const [estopDb, setEstopDb] = useState('100');
  const [estopOffset, setEstopOffset] = useState('0');
  const [estopBit, setEstopBit] = useState('0');
  const remoteConnStr = () => {
    const driver = 'ODBC Driver 17 for SQL Server';
    const server = cfg?.sql_server || '';
    const db = cfg?.sql_database || 'HiPotDB_Central';
    const user = cfg?.sql_user || '';
    const pwd = cfg?.sql_password || '';
    return user
      ? `Driver={${driver}};Server=${server};Database=${db};Uid=${user};Pwd=${pwd};`
      : `Driver={${driver}};Server=${server};Database=${db};Trusted_Connection=yes;`;
  };
  const loadLog = () => invoke<any[]>('import_export_log_list', { limit: 20 }).then(setImpLog).catch(() => setImpLog([]));
  useEffect(() => {
    loadLog();
    invoke<any>('get_config').then(c => {
      setHold(String(c?.result_hold_seconds ?? '10'));
      setCfg(c || {});
      setEstopInput(String(c?.estop_input ?? 'I0.0'));
      setEstopNc(String(c?.estop_nc ?? '1'));
      setEstopSource(String(c?.estop_source ?? 'DB').toUpperCase());
      setEstopDb(String(c?.estop_db ?? '100'));
      setEstopOffset(String(c?.estop_offset ?? '0'));
      setEstopBit(String(c?.estop_bit ?? '0'));
    }).catch(() => {});
    invoke<any>('local_db_config_get').then(r => setLocalDbCfg(r || { use_sqlite: '0', server: '.\\SQLEXPRESS', name: 'HiPotDB', user: '', password: '' })).catch(() => {});
    invoke<any>('audit_table_names').then(r => setTableNames(r?.tables ?? [])).catch(() => {});
   
    getVersion().then(setAppVersion).catch(() => setAppVersion('1.0.0'));
    invoke<any>('plc_status_info').then(setPlcStatus).catch(() => {});
    invoke<any>('hipot_status').then(setHipotStatus).catch(() => {});
  }, []);
  const doExport = async () => {
    try {
      const data = await invoke<string>('config_export');
      const blob = new Blob([data], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `config_export_${new Date().toISOString().slice(0,10)}.json`; a.click();
      loadLog();
    } catch (e: any) { setMsg(String(e?.message ?? e)); }
  };
  const doImport = async (f: File) => {
    try {
      const t = await f.text();
      const r: any = await invoke('config_import', { data: t, mode });
      setMsg(`Import OK: ${r.imported} · Conflictos: ${(r.conflicts ?? []).length}`);
      loadLog();
    } catch (e: any) { setMsg(String(e?.message ?? e)); }
  };
  return (
    <div style={{ minWidth: 0 }}>
      <h2 className="page-title" style={{ marginBottom: 14 }}>Sistema</h2>
      {msg && <div className="toast-err" style={{ background: msg.startsWith('Import OK') ? '#e6f4ea' : undefined }}>{msg}</div>}
      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Espera en resultado</h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
          <span style={{ fontSize: 13, color: 'var(--text-2)' }}>Segundos antes de volver al inicio:</span>
          <input className="input" type="number" inputMode="numeric" min={3} max={60} value={hold} onChange={e => setHold(e.target.value)} style={{ maxWidth: 90 }} />
          <button className="btn primary" onClick={async () => {
            const n = Math.max(3, Math.min(60, parseInt(hold || '10', 10) || 10));
            await invoke('set_config', { values: { result_hold_seconds: String(n) } });
            setHold(String(n)); setHoldMsg(`Guardado: ${n}s`); setTimeout(() => setHoldMsg(''), 2000);
          }}>Guardar</button>
          {holdMsg && <span className="pill on" style={{ fontSize: 12 }}>{holdMsg}</span>}
        </div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Actualizacion y version</h3>
        <div style={{ fontSize: 12, color: 'var(--text-2)', marginBottom: 8 }}>
          Version de la app: <span className="font-mono">{appVersion || '1.0.0'}</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn ok" disabled={checkingUpdate} onClick={async () => {
            setCheckingUpdate(true);
            setUpdateStatus('Buscando actualizaciones...');
            try {
              const update = await check();
              if (update) {
                setUpdateStatus(`Nueva version ${update.version}. Descargando...`);
                await update.downloadAndInstall();
                setUpdateStatus('Instalada. Reiniciando...');
                await relaunch();
              } else {
                setUpdateStatus('Ya tienes la ultima version.');
              }
            } catch (e: any) {
              setUpdateStatus('Error: ' + (e?.message || e));
            } finally {
              setCheckingUpdate(false);
            }
          }}>{checkingUpdate ? 'Buscando...' : 'Buscar actualizaciones'}</button>
          {updateStatus && <span style={{ fontSize: 12, color: 'var(--muted)' }}>{updateStatus}</span>}
        </div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Datos de debug</h3>
        <div style={{ fontSize: 12, color: 'var(--text-2)', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div>Núcleo: <span className="font-mono">Rust (sin HTTP)</span></div>
          <div>PLC: <span className="font-mono">{plcStatus?.ip || cfg?.plc_ip || '-'}</span> ({plcStatus?.connected ? 'conectado' : 'desconectado'})</div>
          <div>Hipot: <span className="font-mono">{hipotStatus?.port || '-'}</span></div>
          <div>SQL: <span className="font-mono">{cfg?.sql_server || '-'}</span> / {cfg?.sql_database || '-'}</div>
          <button className="btn ghost" style={{ fontSize: 12, marginTop: 4 }} onClick={async () => {
            try {
              const h = await invoke<any>('app_health');
              let p: any = { connected: false };
              try {
                const c = await invoke<any>('get_config');
                p = { connected: await invoke<boolean>('plc_status', {
                  ip: c?.plc_ip || '192.168.1.10',
                  rack: parseInt(c?.plc_rack || '0', 10),
                  slot: parseInt(c?.plc_slot || '1', 10),
                }) };
              } catch {}
              let hp: any = { connected: false };
              try { hp = await invoke<any>('hipot_status'); } catch {}
              notify(`Health: ${JSON.stringify(h)}\nPLC: ${JSON.stringify(p)}\nHipot: ${JSON.stringify(hp)}`);
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Ver estado completo</button>
        </div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Previsualizacion de resultado</h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn ok" onClick={() => setPreviewStatus('GOOD')}>Previsualizar OK</button>
          <button className="btn danger" onClick={() => setPreviewStatus('BAD')}>Previsualizar MALO</button>
          {previewStatus && (
            <div style={{
              marginLeft: 12, padding: '6px 14px', borderRadius: 8, fontWeight: 700, fontSize: 14,
              background: previewStatus === 'GOOD' ? '#dcfce7' : '#fee2e2',
              color: previewStatus === 'GOOD' ? 'var(--ok)' : 'var(--bad)',
              border: `1px solid ${previewStatus === 'GOOD' ? '#86efac' : '#fca5a5'}`,
            }}>
              {previewStatus === 'GOOD' ? ' RESULTADO: BUENO' : ' RESULTADO: MALO'}
            </div>
          )}
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
          Solo previsualizacion. No se guarda ni se registra.
        </div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Base de datos local</h3>
        <div style={{ fontSize: 12, color: 'var(--text-2)', marginBottom: 8 }}>
          Motor: <b>SQL Server Express</b> (obligatorio en producción)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-2)' }}>Servidor</label>
            <input className="input" value={localDbCfg.server ?? ''} onChange={e => setLocalDbCfg({ ...localDbCfg, use_sqlite: '0', server: e.target.value })} placeholder=".\\SQLEXPRESS" inputMode="text" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-2)' }}>Base de datos</label>
            <input className="input" value={localDbCfg.name ?? ''} onChange={e => setLocalDbCfg({ ...localDbCfg, use_sqlite: '0', name: e.target.value })} placeholder="HiPotDB" inputMode="text" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-2)' }}>Usuario</label>
            <input className="input" value={localDbCfg.user ?? ''} onChange={e => setLocalDbCfg({ ...localDbCfg, use_sqlite: '0', user: e.target.value })} placeholder="(vacío = trusted)" inputMode="text" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-2)' }}>Contraseña</label>
            <input className="input" type="password" value={localDbCfg.password ?? ''} onChange={e => setLocalDbCfg({ ...localDbCfg, use_sqlite: '0', password: e.target.value })} placeholder="****" inputMode="text" />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn ok" onClick={async () => {
            try {
              const r = await invoke<string>('local_db_config_set', { config: localDbCfg });
              notify(r === 'saved' ? 'Guardado. Reinicia la app para aplicar.' : r);
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Guardar</button>
          <button className="btn" onClick={async () => {
            try {
              const r = await invoke<string>('local_db_test_connection');
              notify(`SQL Express: ${r}`, 'ok');
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Probar SQL Express</button>
          <button className="btn" onClick={async () => {
            try {
              const r = await invoke<string>('db_backup');
              notify(r.startsWith('error:') ? r : `Respaldo: ${r}`, r.startsWith('error:') ? 'error' : 'ok');
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Respaldar BD</button>
          <button className="btn" onClick={async () => {
            try {
              const r = await invoke<any>('local_db_ensure_tables');
              notify(`Tablas locales verificadas. Creadas: ${r.created ?? 0}`, 'ok');
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Crear tablas locales</button>
          <button className="btn" onClick={async () => {
            if (!await askConfirm('¿Migrar los datos de hipot_local.db (SQLite) a SQL Express? Se omite lo que ya exista.')) return;
            try {
              const r = await invoke<any>('local_db_migrate');
              notify(`Migración completada:\n${JSON.stringify(r, null, 2)}`, 'ok');
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Migrar SQLite → SQL Express</button>
          <button className="btn ghost" onClick={() => (window as any).__TAURI__?.core?.invoke?.('open_external', { url: 'https://www.microsoft.com/es-es/sql-server/sql-server-downloads' }).catch?.(() => window.open('https://www.microsoft.com/es-es/sql-server/sql-server-downloads', '_blank'))}>Descargar SQL Express 2025</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
          Fase 7: prepara SQL Express, crea las tablas y migra los datos. La app seguirá usando SQLite hasta completar la migración de comandos (7B/7C).
        </div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Tablas de la base de datos</h3>
        <div style={{ fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>
          Tablas que se crean automaticamente (local y remota):
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {tableNames.map(t => <span key={t} className="pill" style={{ fontSize: 12 }}>{t}</span>)}
          {!tableNames.length && <span style={{ fontSize: 12, color: 'var(--muted)' }}>Cargando...</span>}
        </div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Base de datos remota (SQL Server, opcional)</h3>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>
          Déjala vacía para trabajar solo en modo local. Si configuras un servidor, la app lo prueba al iniciar durante 3 segundos y no bloquea el arranque si no responde.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-2)' }}>Servidor</label>
            <input className="input" value={cfg.sql_server ?? ''} onChange={e => setCfg({ ...cfg, sql_server: e.target.value })} placeholder="192.168.1.200" inputMode="text" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-2)' }}>Base de datos</label>
            <input className="input" value={cfg.sql_database ?? ''} onChange={e => setCfg({ ...cfg, sql_database: e.target.value })} placeholder="HiPotDB_Central" inputMode="text" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-2)' }}>Usuario</label>
            <input className="input" value={cfg.sql_user ?? ''} onChange={e => setCfg({ ...cfg, sql_user: e.target.value })} placeholder="sa" inputMode="text" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-2)' }}>Contraseña</label>
            <input className="input" type="password" value={cfg.sql_password ?? ''} onChange={e => setCfg({ ...cfg, sql_password: e.target.value })} placeholder="****" inputMode="text" />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn ok" onClick={async () => {
            const vals: any = {};
            ['sql_server', 'sql_database', 'sql_user', 'sql_password'].forEach(k => { if (cfg[k] !== undefined) vals[k] = cfg[k]; });
            try { await invoke('set_config', { values: vals }); notify('Guardado', 'ok'); } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Guardar</button>
          <button className="btn" onClick={async () => {
            try {
              const r = await invoke<any>('remote_probe', { remoteConnStr: remoteConnStr() });
              notify(r.online ? 'Servidor remoto conectado' : `Modo local: ${r.message || 'remoto no disponible'}`, r.online ? 'ok' : 'warn');
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Probar remoto</button>
          <button className="btn ghost" onClick={async () => {
            try {
              const r = await invoke<any>('audit_ensure_tables', { connStr: remoteConnStr() });
              notify(r.exists ? 'Tablas creadas/verificadas' : 'No se pudo crear', r.exists ? 'ok' : 'error');
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Crear tablas en remoto</button>
          <button className="btn ghost" onClick={async () => {
            try {
              const r = await invoke<any>('audit_tables_status', { connStr: remoteConnStr() });
              notify(`Conexión: ${r.connected ? 'OK' : 'Sin conexión'}\nTabla: ${r.table_exists ? 'Existe' : 'No existe'}${r.error ? '\n' + r.error : ''}`);
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Verificar conexión</button>
          <button className="btn ghost" onClick={() => { (window as any).__TAURI__?.core?.invoke?.('open_external', { url: 'https://www.microsoft.com/es-es/sql-server/sql-server-downloads' }).catch?.(() => window.open('https://www.microsoft.com/es-es/sql-server/sql-server-downloads', '_blank')); }}>Descargar SQL Express 2025</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
          Para usar SQL Express local, define USE_SQLITE=0 y DB_LOCAL_SERVER en el entorno.
        </div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Teclado en pantalla</h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: 'var(--text-2)' }}>Modo:</span>
          <select className="input" style={{ maxWidth: 200 }} value={kbMode} onChange={e => {
            const v = e.target.value;
            setKbMode(v);
            localStorage.setItem('keyboard_mode', v);
          }}>
            <option value="integrated">Integrado (app)</option>
            <option value="windows">Teclado de Windows</option>
          </select>
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
          {kbMode === 'integrated' ? 'Se usa el teclado virtual de la app.' : 'Se usa el teclado tactil de Windows (TabTip).'}
        </div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Paro de emergencia</h3>
        <div className="row" style={{ alignItems: 'flex-end', gap: 10 }}>
          <div className="field" style={{ flex: '0 1 150px' }}>
            <label>Fuente</label>
            <select className="input" value={estopSource} onChange={e => setEstopSource(e.target.value)}>
              <option value="I">Entrada I</option>
              <option value="DB">DB del PLC</option>
            </select>
          </div>
          {estopSource === 'I' ? (
            <div className="field" style={{ flex: '0 1 160px' }}>
              <label>Entrada PLC</label>
              <input className="input" value={estopInput} onChange={e => setEstopInput(e.target.value.toUpperCase())} placeholder="I0.0" />
            </div>
          ) : (
            <>
              <div className="field" style={{ flex: '0 1 80px' }}>
                <label>DB</label>
                <input className="input" type="number" value={estopDb} onChange={e => setEstopDb(e.target.value)} placeholder="100" />
              </div>
              <div className="field" style={{ flex: '0 1 110px' }}>
                <label>Byte offset</label>
                <input className="input" type="number" value={estopOffset} onChange={e => setEstopOffset(e.target.value)} placeholder="0" />
              </div>
              <div className="field" style={{ flex: '0 1 70px' }}>
                <label>Bit</label>
                <input className="input" type="number" value={estopBit} onChange={e => setEstopBit(e.target.value)} placeholder="0" />
              </div>
            </>
          )}
          <div className="field" style={{ flex: '0 1 240px' }}>
            <label>Tipo de contacto</label>
            <select className="input" value={estopNc} onChange={e => setEstopNc(e.target.value)}>
              <option value="1">NC - normalmente cerrado</option>
              <option value="0">NO - normalmente abierto</option>
            </select>
          </div>
          <button className="btn primary" onClick={async () => {
            try {
              await invoke('set_config', { values: {
                estop_input: estopInput,
                estop_nc: estopNc,
                estop_source: estopSource,
                estop_db: estopDb,
                estop_offset: estopOffset,
                estop_bit: estopBit,
              }});
              notify('Paro de emergencia guardado', 'ok');
            } catch (e: any) { notify('Error: ' + (e?.message || e), 'error'); }
          }}>Guardar</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
          Usa <b>DB100.IB0</b>, bit <b>0</b>: el PLC puente copia ahí la entrada del paro.
          La copia debe ser directa: liberado = 1, presionado = 0; en la app selecciona <b>NC</b>.
          Si el PLC usa <b>NOT "E-STOP"</b>, selecciona <b>NO</b>.
          El PLC puente copia el estado del paro en DB100.IB0, bit 0.
        </div>
      </div>
      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Accesibilidad</h3>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, fontWeight: 600 }}>
          <input
            type="checkbox"
            style={{ width: 18, height: 18 }}
            checked={contrast}
            onChange={e => {
              const on = e.target.checked;
              setContrast(on);
              localStorage.setItem('contrast_mode', on ? '1' : '0');
              document.body.classList.toggle('high-contrast', on);
            }}
          />
          Alto contraste (texto y bordes reforzados)
        </label>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
          Útil en ambientes con mucha luz o pantallas de baja calidad.
        </div>
      </div>
      <div className="card" style={{ minWidth: 0 }}>
        <h3>Import / Export</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
          <button className="btn primary" style={{ flex: '1 1 auto' }} onClick={doExport}>Exportar JSON</button>
          <label className="btn" style={{ cursor: 'pointer', flex: '1 1 auto' }}>Importar<input type="file" accept=".json" hidden onChange={e => e.target.files?.[0] && doImport(e.target.files[0])} /></label>
          <select className="input" style={{ maxWidth: 140, flex: '1 1 130px' }} value={mode} onChange={e => setMode(e.target.value)}><option value="overwrite">Sobreescribir</option><option value="add">Agregar</option><option value="merge">Merge</option></select>
        </div>
        <div style={{ marginTop: 10, fontSize: 12, color: 'var(--muted)' }}>{impLog.map((r: any) => <div key={r.id}>#{r.id} {r.op} ({r.mode}) — {r.status}</div>)}</div>
      </div>
    </div>
  );
}


function ManualTab() {
  const [tags, setTags] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [hipot, setHipot] = useState<{ raw: string; parsed: any } | null>(null);
  const [voltage, setVoltage] = useState(120);
  const [currentMax, setCurrentMax] = useState('5');
  const [testTime, setTestTime] = useState('10');
  const [writing, setWriting] = useState<number | null>(null);

  const load = () => invoke<any>('plc_tags_list').then(setTags).catch(() => setTags([]));
  useEffect(() => { load(); }, []);

  const writeTag = async (tag: any, value: any) => {
    setWriting(tag.id);
    try {
      const r = await invoke<string>('plc_tag_write_by_id', { tagId: tag.id, value });
      if (r !== 'OK') throw new Error(r);
      setMsg(`Escrito ${tag.name} = ${value}`);
      load();
    } catch (e: any) { setMsg(String(e?.message ?? e)); }
    finally { setWriting(null); }
  };

  const hipotCmd = async (action: 'START' | 'STOP' | 'STATUS') => {
    try {
      const r = await invoke<any>('hipot_test', { action });
      if (r?.error) throw new Error(r.error);
      setHipot({ raw: r.response ?? '', parsed: r.parsed ?? {} });
    } catch (e: any) { setMsg(String(e?.message ?? e)); }
  };

  const startHipot = async () => {
    const v = Number(voltage);
    const i = Number(currentMax);
    const t = Number(testTime);
    if (!Number.isFinite(v) || v <= 0 || v > 5000) { setMsg('Voltaje Hipot inválido (1–5000 V).'); return; }
    if (!Number.isFinite(i) || i <= 0 || i > 20) { setMsg('Corriente Hipot inválida (0.1–20 mA).'); return; }
    if (!Number.isFinite(t) || t <= 0 || t > 180) { setMsg('Tiempo Hipot inválido (1–180 s).'); return; }
    const ok = await askConfirm(
      `Aplicar ${v} V AC / ${i} mA / ${t} s con el Hipot. ` +
      'Confirme que el área está despejada, la unidad conectada y nadie toca los terminales HV.'
    );
    if (!ok) return;
    try {
      const prep = await invoke<any>('hipot_prepare', { voltage: v, currentMax: i, time: t });
      if (prep?.error || prep?.ok === false) throw new Error(prep?.error ?? 'No se pudo preparar el Hipot');
      setMsg(`Hipot preparado: ${v} V · ${i} mA · ${t} s`);
    } catch (e: any) {
      setMsg(String(e?.message ?? e));
      return;
    }
    await hipotCmd('START');
  };

  return (
    <div style={{ minWidth: 0 }}>
      <h2 className="page-title" style={{ marginBottom: 14 }}>Manual avanzado (sin registro)</h2>
      {msg && <div style={{ marginBottom: 8, fontSize: 12, color: 'var(--text-2)' }}>{msg}</div>}

      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Salidas del PLC (tags)</h3>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>
          Escribe valores directamente en los tags del PLC. No se guarda en BD.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflow: 'auto' }}>
          {tags.map((t: any) => (
            <div key={t.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
              <span style={{ flex: '1 1 120px', fontSize: 13, fontWeight: 600 }}>{t.name}</span>
              <span style={{ fontSize: 12, color: 'var(--muted)', flex: '0 1 80px' }}>{t.data_type}</span>
              <input className="input" style={{ maxWidth: 100, flex: '0 1 100px' }}
                defaultValue={t.value ?? ''} id={`tag-${t.id}`}
                placeholder="valor" />
              <button className="btn primary" style={{ fontSize: 12 }}
                disabled={writing === t.id}
                onClick={() => {
                  const inp = document.getElementById(`tag-${t.id}`) as HTMLInputElement;
                  writeTag(t, inp?.value ?? '');
                }}>
                {writing === t.id ? '...' : 'Escribir'}
              </button>
            </div>
          ))}
          {!tags.length && <div style={{ fontSize: 12, color: 'var(--muted)' }}>No hay tags configurados.</div>}
        </div>
      </div>

      <div className="card" style={{ minWidth: 0 }}>
        <h3>Hipot manual (sin registro)</h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          <span style={{ fontSize: 13, color: 'var(--text-2)' }}>Voltaje:</span>
          <select className="input" style={{ maxWidth: 120 }} value={voltage} onChange={e => setVoltage(+e.target.value)}>
            {[110, 120, 208, 220, 240, 1500].map(v => <option key={v} value={v}>{v} V</option>)}
          </select>
          <span style={{ fontSize: 13, color: 'var(--text-2)' }}>Corriente (mA):</span>
          <input className="input" inputMode="decimal" style={{ maxWidth: 100 }} value={currentMax}
            onChange={e => setCurrentMax(e.target.value)} />
          <span style={{ fontSize: 13, color: 'var(--text-2)' }}>Tiempo (s):</span>
          <input className="input" inputMode="decimal" style={{ maxWidth: 100 }} value={testTime}
            onChange={e => setTestTime(e.target.value)} />
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn ok" onClick={startHipot}>Iniciar Hipot</button>
          <button className="btn danger" onClick={() => hipotCmd('STOP')}>Detener</button>
          <button className="btn" onClick={() => hipotCmd('STATUS')}>Consultar estado</button>
          {hipot && (
            <span style={{ fontSize: 12, color: 'var(--text-2)', marginLeft: 8 }}>
              {hipot.raw || '-'} {hipot.parsed?.voltage != null ? `→ ${hipot.parsed.voltage}V` : ''} {hipot.parsed?.pass ? 'PASS' : hipot.parsed?.pass === false ? 'FAIL' : ''}
            </span>
          )}
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
          No guarda en BD. Antes de TEST se prepara el paso ACW con el voltaje, corriente y tiempo indicados.
          Confirme siempre que el área HV está despejada.
        </div>
      </div>
    </div>
  );
}


function PlcIoTab() {
  const [status, setStatus] = useState<any>(null);
  const [err, setErr] = useState('');

  const load = () => {
    invoke<any>('plc_io_status').then(setStatus).catch(e => setErr(String(e?.message ?? e)));
  };

  useEffect(() => {
    load();
    const id = setInterval(load, 2000);
    return () => clearInterval(id);
  }, []);

  const toggle = async (q: string, val: boolean) => {
    try {
      const r = await invoke<string>('plc_io_write', { q, value: val });
      if (r !== 'OK') throw new Error(r);
      load();
    } catch (e: any) { setErr(String(e?.message ?? e)); }
  };

  const Q_LABELS: Record<string, string> = {
    "Q0.0": "KM2 (120VAC)", "Q0.1": "KM1 (220VAC)", "Q0.2": "K2 (SSR 0-20A)",
    "Q0.3": "K8 (Relay 0-1A)", "Q0.4": "K9 (Relay 0-10A)", "Q0.5": "K3 (FAN)",
    "Q0.6": "K4 (LIGHT)", "Q0.7": "K5 (FRAME)", "Q1.0": "K6 (DOOR)",
    "Q1.1": "K7 (DRAIN)", "Q2.0": "K1 (DEFROST)", "Q2.1": "Libre", "Q2.2": "Libre",
  };
  const I_LABELS: Record<string, string> = {
    "I0.0": "Paro de Emergencia", "I0.1": "NA KM1 (220VAC)", "I0.2": "NA KM2 (110VAC)",
  };
  const IA_LABELS: Record<string, string> = {
    "IA1": "Amplificador 0-1A", "IA2": "Amplificador 0-10A",
    "IA3": "Amplificador 0-20A", "IA4": "Amplificador 0-220VAC",
  };

  return (
    <div style={{ minWidth: 0 }}>
      <h2 className="page-title" style={{ marginBottom: 14 }}>Monitor PLC (IO) - Lectura y escritura de Q</h2>
      {(err || status?.error) && <div className="toast-err">{err || status?.error}</div>}
      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>
        Actualizacion automatica cada 2 segundos. Los indicadores muestran el estado en tiempo real.
      </div>

      {status?.estop_address && (
        <div className="card" style={{ marginBottom: 10, background: status?.estop_raw ? '#e6f4ea' : '#fef2f2', borderColor: status?.estop_raw ? '#a8d0b4' : '#fecaca' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <b>Paro de emergencia</b>
            <span className="mono" style={{ fontSize: 12 }}>{status.estop_address}</span>
            <span className={`pill ${status.estop_raw ? 'on' : 'off'}`}>
              {status.estop_raw == null ? 'sin lectura' : status.estop_raw ? '1' : '0'}
            </span>
            {status.read_ok === false && <span style={{ fontSize: 12, color: 'var(--bad)' }}>No se pudo leer</span>}
          </div>
        </div>
      )}

      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Salidas digitales (Q)</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 6 }}>
          {Object.entries(status?.outputs ?? {}).map(([q, v]) => (
            <div key={q} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', background: '#fff', borderRadius: 6, border: '1px solid var(--line)' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: v ? 'var(--ok)' : '#94a3b8', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ fontSize: 12 }}>{q}</b>
                <div style={{ fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{Q_LABELS[q] || ''}</div>
              </div>
              <span className={`pill ${v ? 'on' : ''}`} style={{ fontSize: 12 }}>{v ? 'ON' : 'OFF'}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 10 }}>
        <h3>Entradas digitales (I)</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 6 }}>
          {Object.entries(status?.inputs ?? {}).map(([i, v]) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', background: '#fff', borderRadius: 6, border: '1px solid var(--line)' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: v ? 'var(--accent)' : '#94a3b8', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ fontSize: 12 }}>{i}</b>
                <div style={{ fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{I_LABELS[i] || ''}</div>
              </div>
              <span className={`pill ${v ? 'accent' : ''}`} style={{ fontSize: 12 }}>{v ? 'ON' : 'OFF'}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ minWidth: 0 }}>
        <h3>Entradas analogicas (IA)</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 6 }}>
          {Object.entries(status?.analog ?? {}).map(([ia, v]) => (
            <div key={ia} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', background: '#fff', borderRadius: 6, border: '1px solid var(--line)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ fontSize: 12 }}>{ia}</b>
                <div style={{ fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{IA_LABELS[ia] || ''}</div>
              </div>
              <span className="pill" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{Number(v).toFixed(2)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
