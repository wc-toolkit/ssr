use serde_json::{json, Map, Value};
use std::cell::RefCell;
use std::collections::BTreeMap;
use std::time::{Duration, Instant};

/// Opt-in stage timings. When disabled, `time` runs the closure without reading the clock.
pub struct Profiler {
    enabled: bool,
    stages: RefCell<BTreeMap<&'static str, (Duration, u64)>>,
}

impl Profiler {
    pub fn new(enabled: bool) -> Self {
        Self { enabled, stages: RefCell::new(BTreeMap::new()) }
    }

    pub fn time<T>(&self, stage: &'static str, run: impl FnOnce() -> T) -> T {
        if !self.enabled {
            return run();
        }
        let started = Instant::now();
        let value = run();
        self.record(stage, started.elapsed());
        value
    }

    fn record(&self, stage: &'static str, elapsed: Duration) {
        let mut stages = self.stages.borrow_mut();
        let entry = stages.entry(stage).or_insert((Duration::ZERO, 0));
        entry.0 += elapsed;
        entry.1 += 1;
    }

    /// Counts an event without timing it, such as a bytecode cache miss.
    pub fn count(&self, stage: &'static str) {
        if self.enabled {
            self.stages.borrow_mut().entry(stage).or_insert((Duration::ZERO, 0)).1 += 1;
        }
    }

    /// `{ stage: { ms, count } }`, with `ms` summed over the render.
    pub fn into_json(self) -> Value {
        let mut out = Map::new();
        for (stage, (elapsed, count)) in self.stages.into_inner() {
            out.insert(stage.to_string(), json!({ "ms": elapsed.as_secs_f64() * 1000.0, "count": count }));
        }
        Value::Object(out)
    }
}
