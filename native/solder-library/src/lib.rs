//! Solder's runtime library (DT-121): the functions a compiled OVI computes inside its module that are too large to
//! write as WebAssembly by hand. Built for `wasm32-unknown-unknown` (`scripts/build-library.mjs`), its memory imported
//! from the module; Solder's encoder joins the functions an OVI calls into its module (`core/compiler/library-join.ts`).
//! On the host it builds too, without what reaches the module's memory, for its unit tests.

#![cfg_attr(target_arch = "wasm32", no_std)]

extern crate alloc;

pub mod decimal;
pub mod delimited_rows;
pub mod error_message;
pub mod error_texts;
pub mod event_registrations;
pub mod event_table;
#[cfg(target_arch = "wasm32")]
pub mod error_out;
#[cfg(target_arch = "wasm32")]
pub mod event_run;
#[cfg(target_arch = "wasm32")]
pub mod event_registration_exports;
pub mod format;
pub mod format_into;
pub mod library_layout;
mod elementary_exports;
pub mod special;
pub mod special_exports;
pub mod array;
pub mod regex;
pub mod time;
pub mod flattened;
pub mod match_pattern;
pub mod text_functions;
pub mod encodings;
#[cfg(target_arch = "wasm32")]
pub mod array_exports;
pub mod math_exports;
pub mod memory;
pub mod paths;
pub mod notifier_table;
#[cfg(target_arch = "wasm32")]
pub mod notifier_exports;
pub mod occurrence_table;
#[cfg(target_arch = "wasm32")]
pub mod occurrence_exports;
pub mod queue_table;
pub mod refnum_table;
pub mod remembered;
#[cfg(target_arch = "wasm32")]
pub mod synchronization_run;
#[cfg(target_arch = "wasm32")]
pub mod wait_record;
pub mod waits;
#[cfg(target_arch = "wasm32")]
pub mod queue_exports;
pub mod scan;
pub mod spreadsheet;
pub mod text;
pub mod collection;
pub mod ordered_tree;
pub mod value_order;
pub mod counted;
pub mod variant_codec;
pub mod variant_convert;
pub mod variant_equal;
pub mod variant_type;
pub mod variant_value;
#[cfg(target_arch = "wasm32")]
pub mod variant_exports;
#[cfg(target_arch = "wasm32")]
pub mod collection_exports;

#[cfg(target_arch = "wasm32")]
pub mod number_exports;
#[cfg(target_arch = "wasm32")]
pub mod path_exports;
#[cfg(target_arch = "wasm32")]
pub mod spreadsheet_exports;
#[cfg(target_arch = "wasm32")]
pub mod format_exports;
#[cfg(target_arch = "wasm32")]
pub mod string_exports;
#[cfg(target_arch = "wasm32")]
pub mod text_exports;
#[cfg(target_arch = "wasm32")]
pub mod time_exports;
#[cfg(target_arch = "wasm32")]
pub mod flatten_exports;
#[cfg(target_arch = "wasm32")]
pub mod file_record;
#[cfg(target_arch = "wasm32")]
pub mod file_common;
#[cfg(target_arch = "wasm32")]
pub mod file_size_close;
#[cfg(target_arch = "wasm32")]
pub mod asynchronous_calls;
#[cfg(target_arch = "wasm32")]
pub mod ovi_references;
#[cfg(target_arch = "wasm32")]
pub mod file_open_delete;
#[cfg(target_arch = "wasm32")]
pub mod file_text;
#[cfg(target_arch = "wasm32")]
pub mod file_delimited;
#[cfg(target_arch = "wasm32")]
pub mod file_dialog;
#[cfg(target_arch = "wasm32")]
pub mod visa_record;
#[cfg(target_arch = "wasm32")]
pub mod visa;
#[cfg(target_arch = "wasm32")]
pub mod property_rows;
#[cfg(target_arch = "wasm32")]
pub mod instr_property_node;
#[cfg(target_arch = "wasm32")]
pub mod panel_state;
pub mod list_rules;
pub mod tree_items;
#[cfg(target_arch = "wasm32")]
pub mod panel_tree;
#[cfg(target_arch = "wasm32")]
pub mod panel_list;
#[cfg(target_arch = "wasm32")]
pub mod panel_property_node;
#[cfg(target_arch = "wasm32")]
pub mod library_call;
#[cfg(target_arch = "wasm32")]
pub mod button_dialogs;
#[cfg(target_arch = "wasm32")]
pub mod dialog_record;
#[cfg(target_arch = "wasm32")]
pub mod error_dialogs;

/// A panic in the library traps the Run, as a trap of the module does: no message, which would pull in formatting.
#[cfg(target_arch = "wasm32")]
#[panic_handler]
fn panic(_info: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}
