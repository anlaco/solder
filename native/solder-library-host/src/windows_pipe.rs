//! The named pipe of [`crate::transport`] on Windows. Its access list names only the current user, the first instance must
//! be the first of its name, and no other computer may connect.

use std::ffi::{OsStr, OsString, c_void};
use std::fs::{File, OpenOptions};
use std::io;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use std::ptr::null_mut;

use windows_sys::Win32::Foundation::{ERROR_PIPE_CONNECTED, HANDLE, INVALID_HANDLE_VALUE, LocalFree};
use windows_sys::Win32::Security::Authorization::{ConvertSidToStringSidW, ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1};
use windows_sys::Win32::Security::{GetTokenInformation, PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES, TOKEN_QUERY, TOKEN_USER, TokenUser};
use windows_sys::Win32::Storage::FileSystem::{FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_ACCESS_DUPLEX};
use windows_sys::Win32::System::Pipes::{ConnectNamedPipe, CreateNamedPipeW, PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES, PIPE_WAIT, PeekNamedPipe};
use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

pub type Connection = File;

/// Room for a call with a thousand numbers without waiting for the other end to read.
const BUFFER_BYTES: u32 = 64 * 1024;

pub fn new_address(name: &str) -> io::Result<OsString> {
    Ok(format!(r"\\.\pipe\{name}").into())
}

/// A pipe is gone with its last handle.
pub fn forget_address(_address: &OsStr) {}

pub fn connect(address: &OsStr) -> io::Result<Connection> {
    OpenOptions::new().read(true).write(true).open(address)
}

/// Whether a read would answer at once, with bytes, the end or an error.
pub fn has_arrived(connection: &Connection) -> bool {
    let mut available = 0;
    // SAFETY: the pipe is open, and only the count of its bytes is asked for.
    let succeeded = unsafe { PeekNamedPipe(connection.as_raw_handle() as HANDLE, null_mut(), 0, null_mut(), &mut available, null_mut()) };
    succeeded == 0 || available > 0
}

/// The pipe, with the instance the next caller will connect to.
pub struct Listener {
    name: Vec<u16>,
    access: UserOnly,
    waiting: File,
}

impl Listener {
    pub fn new(address: &OsStr) -> io::Result<Listener> {
        let name: Vec<u16> = address.encode_wide().chain([0]).collect();
        let access = UserOnly::new()?;
        let waiting = instance(&name, &access, FILE_FLAG_FIRST_PIPE_INSTANCE)?;
        Ok(Listener { name, access, waiting })
    }

    pub fn accept(&mut self) -> io::Result<Connection> {
        // SAFETY: the handle is this listener's own, open and synchronous.
        if unsafe { ConnectNamedPipe(self.waiting.as_raw_handle() as HANDLE, null_mut()) } == 0 {
            let error = io::Error::last_os_error();
            // Someone who connected before it was asked is connected all the same.
            if error.raw_os_error() != Some(ERROR_PIPE_CONNECTED as i32) {
                return Err(error);
            }
        }
        let next = instance(&self.name, &self.access, 0)?;
        Ok(std::mem::replace(&mut self.waiting, next))
    }
}

fn instance(name: &[u16], access: &UserOnly, extra_flags: u32) -> io::Result<File> {
    let attributes = SECURITY_ATTRIBUTES { nLength: size_of::<SECURITY_ATTRIBUTES>() as u32, lpSecurityDescriptor: access.0, bInheritHandle: 0 };
    let mode = PIPE_TYPE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS;
    // SAFETY: the name ends in zero, and the attributes and their descriptor outlive the call.
    let handle = unsafe { CreateNamedPipeW(name.as_ptr(), PIPE_ACCESS_DUPLEX | extra_flags, mode, PIPE_UNLIMITED_INSTANCES, BUFFER_BYTES, BUFFER_BYTES, 0, &attributes) };
    if handle == INVALID_HANDLE_VALUE {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: the handle was just made and nobody else has it.
    Ok(unsafe { File::from_raw_handle(handle as _) })
}

/// A security descriptor that gives the current user everything and nobody else anything.
struct UserOnly(PSECURITY_DESCRIPTOR);

// SAFETY: the descriptor is memory of the process, read only and freed once, by its one owner.
unsafe impl Send for UserOnly {}

impl UserOnly {
    fn new() -> io::Result<UserOnly> {
        let mut description: Vec<u16> = "D:P(A;;GA;;;".encode_utf16().collect();
        description.extend(current_user()?);
        description.extend(")\0".encode_utf16());
        let mut descriptor: PSECURITY_DESCRIPTOR = null_mut();
        // SAFETY: the text ends in zero and the descriptor's place outlives the call.
        checked(unsafe { ConvertStringSecurityDescriptorToSecurityDescriptorW(description.as_ptr(), SDDL_REVISION_1, &mut descriptor, null_mut()) })?;
        Ok(UserOnly(descriptor))
    }
}

impl Drop for UserOnly {
    fn drop(&mut self) {
        // SAFETY: Windows made it with LocalAlloc, and it is freed only here.
        unsafe { LocalFree(self.0) };
    }
}

/// The current user's identifier as text, with no ending zero.
fn current_user() -> io::Result<Vec<u16>> {
    let mut token: HANDLE = null_mut();
    // SAFETY: the pseudo handle of this process needs no closing, and the token's place outlives the call.
    checked(unsafe { OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) })?;
    // SAFETY: the token was just opened and nobody else has it.
    let token = unsafe { OwnedHandle::from_raw_handle(token as _) };
    let handle = token.as_raw_handle() as HANDLE;
    let mut length = 0;
    // SAFETY: with no room, it only says how much it needs.
    unsafe { GetTokenInformation(handle, TokenUser, null_mut(), 0, &mut length) };
    // Words of eight bytes, since what is written begins with a structure that holds a pointer.
    let mut information = vec![0u64; (length as usize).div_ceil(size_of::<u64>())];
    // SAFETY: the room is as long as it asked for.
    checked(unsafe { GetTokenInformation(handle, TokenUser, information.as_mut_ptr().cast::<c_void>(), length, &mut length) })?;
    let mut text: *mut u16 = null_mut();
    // SAFETY: the information is a TOKEN_USER, whose identifier points inside it.
    checked(unsafe { ConvertSidToStringSidW((*information.as_ptr().cast::<TOKEN_USER>()).User.Sid, &mut text) })?;
    // SAFETY: the text ends in zero; Windows made it with LocalAlloc.
    unsafe {
        let count = (0..).take_while(|&index| *text.add(index) != 0).count();
        let copied = std::slice::from_raw_parts(text, count).to_vec();
        LocalFree(text.cast());
        Ok(copied)
    }
}

fn checked(succeeded: i32) -> io::Result<()> {
    if succeeded == 0 { Err(io::Error::last_os_error()) } else { Ok(()) }
}
