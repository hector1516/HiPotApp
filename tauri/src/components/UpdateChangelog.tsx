
import { motion } from 'framer-motion';

// Modal changelog post-update (doc 10).
export function UpdateChangelog({ version, notes, date, onClose }: {
  version: string; notes: string; date: string; onClose: () => void;
}) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.7)',
               display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }}>
      <div onClick={e => e.stopPropagation()} className="card"
        style={{ borderRadius: 16, padding: 32, maxWidth: 500, width: '90%' }}>
        <h2 style={{ color: 'var(--rail)' }}>HiPotApp v{version}</h2>
        <div style={{ color: 'var(--muted)', fontSize: 14 }}>{new Date(date).toLocaleDateString('es-MX')}</div>
        <pre style={{ background: 'var(--surface-2)', padding: 16, borderRadius: 8, whiteSpace: 'pre-wrap' }}>
          {notes || 'Sin notas.'}
        </pre>
        <button type="button" className="btn primary lg" onClick={onClose}>Entendido</button>
      </div>
    </motion.div>
  );
}
