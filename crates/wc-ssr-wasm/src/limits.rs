use serde::Deserialize;
use std::time::{Duration, Instant};

/// Per-render resource limits from the host. A `null` field disables that limit.
#[derive(Debug, Deserialize, Default, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub struct Limits {
    pub timeout_ms: Option<u64>,
    pub memory_bytes: Option<usize>,
}

/// The limits for one render, started when the render begins.
pub struct Budget {
    limits: Limits,
    deadline: Option<Instant>,
}

impl Budget {
    pub fn start(limits: Limits) -> Self {
        let deadline = limits.timeout_ms.map(|ms| Instant::now() + Duration::from_millis(ms));
        Self { limits, deadline }
    }

    pub fn memory_bytes(&self) -> Option<usize> {
        self.limits.memory_bytes
    }

    /// The JavaScript interrupt check: true once the deadline has passed.
    pub fn interrupt_check(&self) -> Option<impl FnMut() -> bool + 'static> {
        let deadline = self.deadline?;
        Some(move || Instant::now() >= deadline)
    }

    /// Rewrites an engine error into a limit error when a limit caused it.
    pub fn explain(&self, error: String) -> String {
        if let (Some(deadline), Some(ms)) = (self.deadline, self.limits.timeout_ms) {
            if Instant::now() >= deadline {
                return format!("render exceeded the time limit of {ms} ms");
            }
        }
        if let Some(bytes) = self.limits.memory_bytes {
            if error.contains("out of memory") {
                return format!("render exceeded the memory limit of {bytes} bytes");
            }
        }
        error
    }
}
