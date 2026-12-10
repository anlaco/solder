//! The resource manager: the open sessions, each behind its own lock, so a Read that waits on one
//! instrument does not hold back another; the serial ports they share; and the port table.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError, Weak};

use crate::port_table::{PortTable, Resolved};
use crate::resource::ResourceAddress;
use crate::session::{Attributes, AttributesChange, ReadResult, SerialPort, Session, SessionId, WriteResult};
use crate::status::Status;
use crate::vxi11::PORTMAPPER_PORT;

/// Sessions are numbered from 1, so that 0 stays "no session", as an unwired VISA refnum.
const FIRST_SESSION: SessionId = 1;

/// What VISA Open gives: the session, and the name its resource name out shows.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Opened {
    pub session: SessionId,
    pub name_out: String,
}

/// The process' one resource manager, as VISA's default resource manager: every embedder of Solder's VISA in a process
/// (the addon's JavaScript operations, the engine's native imports, DT-128 §3) opens and finds its sessions here.
static DEFAULT_RESOURCE_MANAGER: LazyLock<ResourceManager> = LazyLock::new(ResourceManager::new);

/// The process' default resource manager.
pub fn default_resource_manager() -> &'static ResourceManager {
    &DEFAULT_RESOURCE_MANAGER
}

pub struct ResourceManager {
    sessions: Mutex<HashMap<SessionId, Arc<Mutex<Session>>>>,
    /// The open sessions of each resource, the first opened first, for every embedder of the process: LabVIEW finds a
    /// resource's open session by its name alone, from another VI, after the VI that opened it stopped or left memory
    /// (measured, labview-captures/reports/2026-12-10-visa-session-lifetime.md).
    by_resource: Mutex<HashMap<ResourceAddress, Vec<SessionId>>>,
    next_session: AtomicU32,
    /// By device: a port stays open while a session is on it, and a second Open shares it (measured: two
    /// sessions on ASRL1 both open, which Windows allows only through one handle).
    serial_ports: Mutex<HashMap<String, Weak<Mutex<SerialPort>>>>,
    port_table: Mutex<PortTable>,
    /// Where VXI-11's portmapper is asked: 111, or a free port a test's instrument listens on.
    portmapper_port: u16,
}

impl Default for ResourceManager {
    fn default() -> Self {
        ResourceManager::with_port_table(PortTable::from_default_location())
    }
}

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl ResourceManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn with_port_table(port_table: PortTable) -> Self {
        ResourceManager {
            sessions: Mutex::new(HashMap::new()),
            by_resource: Mutex::new(HashMap::new()),
            next_session: AtomicU32::new(FIRST_SESSION),
            serial_ports: Mutex::new(HashMap::new()),
            port_table: Mutex::new(port_table),
            portmapper_port: PORTMAPPER_PORT,
        }
    }

    /// The same manager, asking VXI-11's portmapper on `port` instead of 111.
    pub fn with_portmapper_port(mut self, port: u16) -> Self {
        self.portmapper_port = port;
        self
    }

    /// VISA Open with duplicate session FALSE: the session already open on the resource, from any VI (measured: the same
    /// refnum and one connection, labview-captures/reports/2026-12-10-visa-open-on-open-name.md), or a new one.
    pub fn open(&self, resource: &str) -> Result<Opened, Status> {
        let resolved = locked(&self.port_table).resolve(resource)?;
        if let Some(&session) = locked(&self.by_resource).get(&resolved.address).and_then(|sessions| sessions.first()) {
            return Ok(Opened { session, name_out: resolved.name_out });
        }
        self.open_session(resolved)
    }

    /// VISA Open with duplicate session TRUE: a new session even when one is open on the resource (measured: a second
    /// connection; LabVIEW also suffixes its name out with " (1)", which this does not give yet).
    pub fn open_duplicate(&self, resource: &str) -> Result<Opened, Status> {
        let resolved = locked(&self.port_table).resolve(resource)?;
        self.open_session(resolved)
    }

    /// A new session to the resource `resolved` names.
    fn open_session(&self, resolved: Resolved) -> Result<Opened, Status> {
        let id = self.next_session.fetch_add(1, Ordering::Relaxed);
        let session = match &resolved.address {
            ResourceAddress::TcpSocket { host, port } => Session::open_socket(host, *port)?,
            ResourceAddress::LanInstrument { host, device_name } => Session::open_lan_instrument(host, device_name, self.portmapper_port)?,
            serial => {
                let device = locked(&self.port_table).device_of(serial)?;
                Session::open_serial(self.serial_port(&device)?, id)
            }
        };
        locked(&self.sessions).insert(id, Arc::new(Mutex::new(session)));
        locked(&self.by_resource).entry(resolved.address).or_default().push(id);
        Ok(Opened { session: id, name_out: resolved.name_out })
    }

    /// The open session of a resource string or alias, the first opened when there are several (measured once: Close by
    /// name closed the first session and left a duplicate); none when it has none or the name is no resource.
    pub fn session_named(&self, resource: &str) -> Option<SessionId> {
        let address = locked(&self.port_table).resolve(resource).ok()?.address;
        locked(&self.by_resource).get(&address)?.first().copied()
    }

    /// The port open on `device`, or the device opened now.
    fn serial_port(&self, device: &str) -> Result<Arc<Mutex<SerialPort>>, Status> {
        let mut ports = locked(&self.serial_ports);
        if let Some(open) = ports.get(device).and_then(Weak::upgrade) {
            return Ok(open);
        }
        let port = SerialPort::open(device)?;
        ports.retain(|_, port| port.strong_count() > 0);
        ports.insert(device.to_string(), Arc::downgrade(&port));
        Ok(port)
    }

    /// VISA Close of a session that is open. (LabVIEW's warning for one that is not is given by the runtime,
    /// which knows whether the session was ever live.)
    pub fn close(&self, session: SessionId) -> Status {
        if locked(&self.sessions).remove(&session).is_none() {
            return Status::ERROR_INVALID_OBJECT;
        }
        let mut by_resource = locked(&self.by_resource);
        by_resource.values_mut().for_each(|sessions| sessions.retain(|&open| open != session));
        by_resource.retain(|_, sessions| !sessions.is_empty());
        Status::SUCCESS
    }

    /// VISA Write.
    pub fn write(&self, session: SessionId, data: &[u8]) -> WriteResult {
        self.with_session(session, |open| open.write(data))
            .unwrap_or_else(|status| WriteResult { count: 0, status })
    }

    /// VISA Read.
    pub fn read(&self, session: SessionId, count: usize) -> ReadResult {
        self.with_session(session, |open| open.read(count))
            .unwrap_or_else(|status| ReadResult { data: Vec::new(), status })
    }

    /// A VISA Property Node that reads.
    pub fn attributes(&self, session: SessionId) -> Result<Attributes, Status> {
        self.with_session(session, |open| open.attributes())
    }

    /// A VISA Property Node that writes.
    pub fn change_attributes(&self, session: SessionId, change: AttributesChange) -> Status {
        self.with_session(session, |open| open.change_attributes(change)).unwrap_or_else(|status| status)
    }

    /// Serial Settings ▸ Number of Bytes at Serial Port.
    pub fn bytes_at_port(&self, session: SessionId) -> Result<usize, Status> {
        self.with_session(session, |open| open.bytes_at_port())?
    }

    fn with_session<T>(&self, session: SessionId, operation: impl FnOnce(&mut Session) -> T) -> Result<T, Status> {
        let open = locked(&self.sessions).get(&session).cloned().ok_or(Status::ERROR_INVALID_OBJECT)?;
        let mut open = locked(&open);
        Ok(operation(&mut open))
    }
}
