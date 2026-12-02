//! Estado de aborto compartido entre UI, Hipot y motor de secuencia.

use std::sync::atomic::{AtomicBool, Ordering};

static ABORT_REQUESTED: AtomicBool = AtomicBool::new(false);
static ESTOP_ACTIVE: AtomicBool = AtomicBool::new(false);

/// Limpia aborto **y** paro. No usar para reaprobar un ciclo: borra el latch
/// de emergencia. Para limpiar solo el aborto pendiente, usar [`reset_if_safe`].
#[allow(dead_code)] // API de estado: los flujos usan reset_if_safe
pub fn clear() {
    ABORT_REQUESTED.store(false, Ordering::SeqCst);
    ESTOP_ACTIVE.store(false, Ordering::SeqCst);
}

pub fn request() {
    ABORT_REQUESTED.store(true, Ordering::SeqCst);
}

pub fn is_requested() -> bool {
    ABORT_REQUESTED.load(Ordering::SeqCst)
}

/// Limpia el aborto pendiente sin tocar el latch de paro de emergencia.
///
/// Devuelve `true` si el aborto quedó limpio. Con un E-stop activo devuelve
/// `false` y deja el aborto puesto, para que ningún ciclo arranque.
pub fn reset_if_safe() -> bool {
    if is_estop() {
        return false;
    }
    ABORT_REQUESTED.store(false, Ordering::SeqCst);
    true
}

pub fn set_estop(active: bool) {
    ESTOP_ACTIVE.store(active, Ordering::SeqCst);
    if active {
        ABORT_REQUESTED.store(true, Ordering::SeqCst);
    }
}

pub fn is_estop() -> bool {
    ESTOP_ACTIVE.load(Ordering::SeqCst)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    // Los tests comparten los mismos atómicos del proceso: se serializan.
    static TEST_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn reset_if_safe_clears_abort_without_estop() {
        let _lock = TEST_LOCK.lock().unwrap();
        clear();
        request();
        assert!(is_requested());
        assert!(reset_if_safe());
        assert!(!is_requested());
        assert!(!is_estop());
        clear();
    }

    #[test]
    fn reset_if_safe_keeps_abort_while_estop_active() {
        let _lock = TEST_LOCK.lock().unwrap();
        clear();
        set_estop(true);
        assert!(is_requested());
        assert!(!reset_if_safe());
        assert!(is_requested());
        assert!(is_estop());
        clear();
    }

    #[test]
    fn releasing_estop_leaves_abort_set_until_reset() {
        let _lock = TEST_LOCK.lock().unwrap();
        clear();
        set_estop(true);
        set_estop(false);
        assert!(is_requested());
        assert!(!is_estop());
        assert!(reset_if_safe());
        assert!(!is_requested());
        clear();
    }
}
