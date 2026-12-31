//! The functions of Programming ▸ Array over elements of any type (DT-154): what an element is in the module's memory (element.rs), and what each
//! function does with them, said as which element goes where (order.rs) or searched (search.rs).

#[cfg(target_arch = "wasm32")]
pub mod element;
#[cfg(target_arch = "wasm32")]
mod flat_form;
pub mod order;
pub mod search;
