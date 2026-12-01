//! Estado de aborto compartido entre UI, Hipot y motor de secuencia.

use std::sync::atomic::{AtomicBool, Ordering};

static ABORT_REQUESTED: AtomicBool = AtomicBool::new(false);
static ESTOP_ACTIVE: AtomicBool = AtomicBool::new(false);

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

pub fn set_estop(active: bool) {
    ESTOP_ACTIVE.store(active, Ordering::SeqCst);
    if active {
        ABORT_REQUESTED.store(true, Ordering::SeqCst);
    }
}

pub fn is_estop() -> bool {
    ESTOP_ACTIVE.load(Ordering::SeqCst)
}
