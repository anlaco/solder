//! Each expected result was seen in LabVIEW: scripts a1 to a5 of labview-captures/tree/scripts.
use super::*;
use alloc::string::{String, ToString};

fn arguments(parts: &[&dyn Fn(&mut Vec<u8>)]) -> Vec<u8> {
    let mut bytes = Vec::new();
    parts.iter().for_each(|part| part(&mut bytes));
    bytes
}
fn text(value: &'static str) -> impl Fn(&mut Vec<u8>) {
    move |bytes| put_text(bytes, value.as_bytes())
}
fn number(value: i32) -> impl Fn(&mut Vec<u8>) {
    move |bytes| put_number(bytes, value)
}
const NO_CELLS: i32 = 0;

fn end(tree: &mut Tree, label: &'static str, tag: &'static str, indent: i32, child_only: i32) -> Result<String, i32> {
    tree.run(method::ADD_ITEM_TO_END, &arguments(&[&text(label), &number(NO_CELLS), &text(tag), &number(indent), &number(child_only)])).map(tag_of)
}
fn add(tree: &mut Tree, parent: &'static str, position: i32, label: &'static str, tag: &'static str) -> Result<String, i32> {
    tree.run(method::ADD_ITEM, &arguments(&[&text(parent), &number(position), &text(label), &number(NO_CELLS), &text(tag), &number(0)])).map(tag_of)
}
fn tag_of(answer: Vec<u8>) -> String {
    String::from_utf8(Reader(&answer).text()).unwrap()
}
fn ask(tree: &mut Tree, method: u32, tag: &'static str) -> Result<String, i32> {
    tree.run(method, &arguments(&[&text(tag)])).map(tag_of)
}
/// The tags in order, each with a dot for each level.
fn outline(tree: &Tree) -> String {
    let of = |item: &Item| ".".repeat(item.indent as usize) + &String::from_utf8_lossy(&item.tag);
    tree.items.iter().map(of).collect::<Vec<_>>().join(" ")
}
fn tree(items: &[(&'static str, i32)]) -> Tree {
    let mut made = Tree::default();
    for (label, indent) in items {
        end(&mut made, label, "", *indent, 0).unwrap();
    }
    made
}

#[test]
fn an_item_goes_where_its_position_says_and_the_first_when_none_is_given() {
    let mut tree = tree(&[("A", 0), ("B", 1), ("C", 1), ("D", 0)]);
    for (parent, position, tag) in [("A", 0, "p0"), ("A", 1, "p1"), ("A", 99, "p99"), ("A", -1, "pm"), ("", 1, "r1")] {
        assert_eq!(add(&mut tree, parent, position, tag, ""), Ok(tag.to_string()));
    }
    assert_eq!(outline(&tree), "A .p0 .p1 .B .C .p99 .pm r1 D");
    assert_eq!(add(&mut tree, "A", -2, "x", ""), Err(NO_SUCH_PLACE));
    assert_eq!(add(&mut tree, "nope", 0, "x", ""), Err(NO_SUCH_PLACE));
}

#[test]
fn a_tag_is_the_one_asked_or_the_text_and_a_taken_one_gets_a_number() {
    let mut tree = tree(&[("A", 0)]);
    assert_eq!([add(&mut tree, "", 0, "A", ""), add(&mut tree, "", 0, "A", ""), add(&mut tree, "", 0, "zz", "A")], ["A_1", "A_2", "A_3"].map(|tag| Ok(tag.to_string())));
    assert_eq!(["", "", "x_1", "x_1", "x", "x"].map(|label| end(&mut tree, label, "", 0, 0).unwrap()), ["_1", "_2", "x_1", "x_1_1", "x", "x_2"]);
    assert_eq!(tree.active, b"x_2");
}

#[test]
fn an_item_at_the_end_is_one_level_in_at_most_and_never_under_one_that_takes_no_children() {
    let mut tree = tree(&[("A", 0)]);
    assert_eq!(end(&mut tree, "E", "", 5, 0), Err(NO_SUCH_PLACE));
    assert_eq!(end(&mut tree, "N", "", -1, 0), Err(NO_SUCH_PLACE), "LabVIEW takes it and then crashes");
    assert_eq!(end(&mut tree, "only", "", 0, 1), Ok("only".to_string()));
    assert_eq!(end(&mut tree, "u", "", 1, 0), Err(PARENT_TAKES_NONE));
    assert_eq!(add(&mut tree, "only", 0, "u", ""), Err(PARENT_TAKES_NONE));
}

#[test]
fn several_items_are_added_all_or_none() {
    let many = |rows: &[(&'static str, i32, i32, i32)]| {
        let mut bytes = Vec::new();
        put_number(&mut bytes, rows.len() as i32);
        for (label, indent, child_only, symbol) in rows {
            bytes.extend(arguments(&[&text(label), &number(1), &text("cell"), &text(""), &number(*indent), &number(*child_only), &number(*symbol)]));
        }
        bytes
    };
    let mut tree = Tree::default();
    let answer = tree.run(method::ADD_MULTIPLE_ITEMS_TO_END, &many(&[("a", 0, 0, 0), ("B", 1, 0, 3), ("B", 1, 1, -1), ("a", 0, 0, 0)])).unwrap();
    assert_eq!(Reader(&answer).texts(), ["a", "B", "B_1", "a_1"].map(|tag| tag.as_bytes().to_vec()));
    assert_eq!((outline(&tree).as_str(), tree.items[1].symbol, tree.items[2].child_only, tree.items[2].cells.len()), ("a .B .B_1 a_1", 3, true, 1));
    for wrong in [many(&[("D", 0, 0, 0), ("E", 7, 0, 0)]), many(&[("G", 0, 1, 0), ("H", 1, 0, 0)])] {
        assert_eq!(tree.run(method::ADD_MULTIPLE_ITEMS_TO_END, &wrong), Err(NO_SUCH_PLACE));
        assert_eq!((outline(&tree).as_str(), tree.active.as_slice()), ("a .B .B_1 a_1", b"a_1".as_slice()));
    }
}

#[test]
fn deleting_an_item_takes_its_children_or_leaves_them_in_its_place() {
    let delete = |tree: &mut Tree, tag, with_children| tree.run(method::DELETE_ITEM, &arguments(&[&text(tag), &number(with_children)])).map(|_| outline(tree));
    let items = [("A", 0), ("B", 1), ("b1", 2), ("C", 1), ("D", 0)];
    assert_eq!(delete(&mut tree(&items), "B", 0).unwrap(), "A .b1 .C D");
    assert_eq!(delete(&mut tree(&items), "A", 0).unwrap(), "B .b1 C D");
    assert_eq!(delete(&mut tree(&items), "A", 1).unwrap(), "D");
    assert_eq!(delete(&mut tree(&items), "", 0).unwrap(), "");
    assert_eq!(delete(&mut tree(&items), "nope", 0), Err(NO_SUCH_ITEM));
}

#[test]
fn moving_an_item_counts_its_place_once_it_is_out_and_it_never_goes_under_itself() {
    let mut tree = tree(&[("A", 0), ("b1", 1), ("C", 1), ("D", 0), ("d1", 1)]);
    let mut go = |tag, parent, position, carry| {
        let result = tree.run(method::MOVE_ITEM, &arguments(&[&text(tag), &text(parent), &number(position), &number(carry)]));
        (result.map(|_| ()), outline(&tree))
    };
    let done = |outline: &str| (Ok(()), outline.to_string());
    assert_eq!(go("C", "D", 1, 1), done("A .b1 D .d1 .C"));
    assert_eq!(go("A", "D", 0, 1), done("D .A ..b1 .d1 .C"));
    assert_eq!(go("D", "A", 0, 1), (Err(NO_SUCH_PLACE), "D .A ..b1 .d1 .C".to_string()));
    assert_eq!(go("A", "", 0, 0), done("A D .b1 .d1 .C"));
    assert_eq!(go("D", "A", 0, 0), done("A .D b1 d1 C"));
}

#[test]
fn items_open_and_close_and_the_tags_lead_from_one_to_another() {
    let mut tree = tree(&[("a", 0), ("b", 1), ("c", 2), ("d", 0)]);
    let shown = |tree: &Tree| tree.displayed().iter().map(|tag| String::from_utf8_lossy(tag).to_string()).collect::<Vec<_>>().join(" ");
    assert_eq!(shown(&tree), "a b c d", "they are born open");
    tree.run(method::OPEN_CLOSE_ALL, &arguments(&[&number(0)])).unwrap();
    assert_eq!(shown(&tree), "a d");
    tree.run(method::OPEN_CLOSE_ITEM, &arguments(&[&text("a"), &number(1)])).unwrap();
    assert_eq!(shown(&tree), "a b d");
    assert_eq!(tree.run(method::OPEN_CLOSE_ITEM, &arguments(&[&text("z"), &number(1)])), Err(NOTHING_TO_OPEN));
    let asked = [(method::GET_PARENT, "c", "b"), (method::GET_PARENT, "a", ""), (method::GET_CHILD, "a", "b"), (method::GET_CHILD, "", "a"), (method::GET_NEXT, "a", "d"), (method::GET_NEXT, "c", ""), (method::GET_PREVIOUS, "d", "a"), (method::GET_PREVIOUS, "b", "")];
    for (method, tag, wanted) in asked {
        assert_eq!(ask(&mut tree, method, tag), Ok(wanted.to_string()), "{method} of {tag}");
    }
    assert_eq!(ask(&mut tree, method::GET_PARENT, "z"), Err(NO_SUCH_ITEM));
    let path = tree.run(method::GET_PATH, &arguments(&[&text("c")])).unwrap();
    assert_eq!(Reader(&path).texts(), ["a", "b", "c"].map(|tag| tag.as_bytes().to_vec()));
}

#[test]
fn a_new_tag_is_a_free_one_and_the_item_stays_as_it_was() {
    let mut tree = tree(&[("A", 0), ("D", 0), ("e", 1)]);
    tree.set_open(b"D", false);
    let mut rename = |tag, new| tag_of(tree.run(method::SET_TAG, &arguments(&[&text(tag), &text(new)])).unwrap());
    assert_eq!([rename("D", "DD"), rename("DD", "A"), rename("A", "")], ["DD", "A_1", "_1"]);
    assert_eq!((outline(&tree).as_str(), tree.is_open(b"A_1")), ("_1 A_1 .e", false));
}

#[test]
fn the_flat_bytes_give_back_the_same_items() {
    let mut made = tree(&[("a", 0), ("b", 1)]);
    made.items[1].cells = alloc::vec![b"x".to_vec(), Vec::new()];
    (made.items[1].disabled, made.items[1].symbol) = (true, -1);
    assert_eq!(items_from(&flat_items(&made.items)), made.items);
    assert_eq!(items_from(&[255; 9]), Vec::new());
}
