//! The layouts of a library call's values (DT-088), as test/core/call-library-handles.test.mjs checked them when they
//! were JavaScript's.

use super::*;

const I8: u8 = 0;
const I16: u8 = 1;
const I32: u8 = 2;
const U8: u8 = 4;
const U64: u8 = 7;

fn doubles(values: &[f64]) -> Vec<u8> {
    values.iter().flat_map(|value| value.to_le_bytes()).collect()
}

#[test]
fn numbers_go_to_c_and_come_back_with_their_sign() {
    assert_eq!(number_bytes(I16, -2), [0xfe, 0xff]);
    assert_eq!(number_record_bits(I8, &[0xff]), -1);
    assert_eq!(number_record_bits(U8, &[0xff]), 255);
    assert_eq!(number_record_bits(U64, &[0xff; 8]), -1, "a U64 is its 64 bits");
    assert_eq!(number_bytes(F32, 0.5f64.to_bits() as i64), 0.5f32.to_le_bytes());
    assert_eq!(f64::from_bits(number_record_bits(F32, &0.5f32.to_le_bytes()) as u64), 0.5);
    assert_eq!(f64::from_bits(number_record_bits(F64, &0.1f64.to_le_bytes()) as u64), 0.1);
}

#[test]
fn a_minimum_size_that_is_no_count_is_zero() {
    assert_eq!(number_as_size(I32, -5), 0);
    assert_eq!(number_as_size(I32, 16), 16);
    assert_eq!(number_as_size(U64, 16), 16);
    assert_eq!(number_as_size(F64, f64::NAN.to_bits() as i64), 0);
}

#[test]
fn a_c_string_has_its_ending_zero_and_its_minimum_size() {
    assert_eq!(c_string_buffer(b"hi", 0), b"hi\0");
    assert_eq!(c_string_buffer(b"hi", 5), b"hi\0\0\0");
    assert_eq!(text_of_c_string(b"hi\0rest"), b"hi");
    assert_eq!(text_of_c_string(b"hi"), b"hi", "a library that wrote over the ending zero");
}

#[test]
fn a_strings_block_is_its_length_and_then_its_bytes() {
    assert_eq!(string_block(b"Hi"), [2, 0, 0, 0, 72, 105]);
    assert_eq!(string_block(b""), [0, 0, 0, 0], "an empty string is only its length");
    assert_eq!(text_of_string_block(&[2, 0, 0, 0, 72, 105, 99, 99]), b"Hi", "bytes past the length are not text");
}

#[test]
fn a_block_shorter_than_its_length_says_gives_what_it_holds() {
    assert_eq!(text_of_string_block(&[9, 0, 0, 0, 72, 105]), b"Hi");
    assert_eq!(text_of_string_block(&[1, 0]), b"");
    assert_eq!(text_of_string_block(&[]), b"", "a null handle");
    assert_eq!(text_of_string_block(&[0xff, 0xff, 0xff, 0xff, 1, 2]), b"", "a negative length is none");
}

#[test]
fn an_arrays_elements_start_where_their_size_aligns_them() {
    let block = array_block(&[3], &doubles(&[1.5, 2.5, 3.0]), 8);
    assert_eq!(block.len(), 8 + 3 * 8, "four bytes of padding after the one dimension size");
    assert_eq!(array_of_block(&block, 1, 8), (vec![3], doubles(&[1.5, 2.5, 3.0]).as_slice()));
    assert_eq!(array_block(&[2], &[0; 8], 4).len(), 4 + 8, "a 32-bit element needs no padding");
    assert_eq!(array_block(&[1, 1, 1], &[0; 8], 8).len(), 16 + 8, "three sizes are twelve bytes, padded to sixteen");
    assert_eq!(array_block(&[1, 1, 1], &[0; 2], 2).len(), 12 + 2);
    let matrix = array_block(&[2, 3], &[1, 0, 2, 0, 3, 0, 4, 0, 5, 0, 6, 0], 2);
    assert_eq!(matrix.len(), 8 + 12);
    assert_eq!(array_of_block(&matrix, 2, 2).0, [2, 3]);
}

#[test]
fn an_array_block_with_fewer_elements_than_its_sizes_say_gives_those_it_holds() {
    let block = array_block(&[4], &[1, 0, 0, 0, 2, 0, 0, 0], 4);
    assert_eq!(array_of_block(&block, 1, 4), (vec![2], &[1, 0, 0, 0, 2, 0, 0, 0][..]));
    assert_eq!(array_of_block(&[], 2, 8), (vec![0, 0], &[][..]), "a null handle");
    let absurd = array_block(&[i32::MAX as usize, i32::MAX as usize, i32::MAX as usize], &[7; 16], 8);
    assert_eq!(array_of_block(&absurd, 3, 8).0[0], 0, "sizes whose product does not fit are not backed by the block");
    let negative = array_block(&[2, -1i32 as usize], &[7; 16], 8);
    assert_eq!(array_of_block(&negative, 2, 8), (vec![0, 0], &[][..]));
}

#[test]
fn a_pascal_string_is_its_length_and_letters_in_256_bytes() {
    let buffer = pascal_string_buffer(b"hi");
    assert_eq!((buffer.len(), &buffer[..3]), (256, &b"\x02hi"[..]));
    let cut = pascal_string_buffer(&[97; 300]);
    assert_eq!((cut.len(), cut[0], cut[255]), (256, 255, 97), "cut to 255, as LabVIEW cuts it");
    assert_eq!(text_of_pascal_string(b"\x02hi!"), b"hi");
    assert_eq!(text_of_pascal_string(b"\x09h"), b"h", "a length the bytes do not back");
    assert_eq!(text_of_pascal_string(b""), b"");
    let long: Vec<u8> = [vec![200], vec![120; 200]].concat();
    assert_eq!(text_of_pascal_string(&long).len(), 200, "a length over 127 is unsigned");
}

#[test]
fn counted_bytes_come_back_and_a_cut_answer_gives_what_there_is() {
    let mut request = Vec::new();
    put_counted(&mut request, b"ab");
    put_counted(&mut request, b"");
    let mut rest = request.as_slice();
    assert_eq!(take_counted(&mut rest), b"ab");
    assert_eq!(take_counted(&mut rest), b"");
    assert_eq!(take_counted(&mut rest), b"");
    assert_eq!(take_counted(&mut &[9, 0, 0, 0, 1][..]), [1]);
}
