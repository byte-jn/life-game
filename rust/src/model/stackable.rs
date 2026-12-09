//! Shared behaviour of everything the player can own several of.

/// Something with a name and a count: items, infos, enchantments and weapons.
pub trait Stackable {
    /// Name used for stacking and lookups.
    fn name(&self) -> &str;
    /// Current count.
    fn count(&self) -> u32;
    /// Mutable access to the count.
    fn count_mut(&mut self) -> &mut u32;

    /// Raises the count by `amount`.
    fn increase(&mut self, amount: u32) {
        let count = self.count_mut();
        *count = count.saturating_add(amount);
    }

    /// Lowers the count, never below zero.
    fn decrease(&mut self, amount: u32) {
        let count = self.count_mut();
        *count = count.saturating_sub(amount);
    }

    /// True if nothing is left.
    fn is_empty(&self) -> bool {
        self.count() == 0
    }

    /// `name` or `name xN` for more than one.
    fn label(&self) -> String {
        if self.count() == 1 {
            self.name().to_string()
        } else {
            format!("{} x{}", self.name(), self.count())
        }
    }
}

/// Adds the entry to the list or, if an entry with the same name exists,
/// increases its count.
///
/// Returns the index of the entry that now holds the stack.
pub fn add_or_stack<T: Stackable>(list: &mut Vec<T>, entry: T) -> usize {
    match position_by_name(list, entry.name()) {
        Some(index) => {
            list[index].increase(entry.count());
            index
        }
        None => {
            list.push(entry);
            list.len() - 1
        }
    }
}

/// Index of the first entry with the given name.
pub fn position_by_name<T: Stackable>(list: &[T], name: &str) -> Option<usize> {
    list.iter().position(|entry| entry.name() == name)
}

/// First entry with the given name.
pub fn find_by_name<'a, T: Stackable>(list: &'a [T], name: &str) -> Option<&'a T> {
    list.iter().find(|entry| entry.name() == name)
}

/// True if the list holds an entry with the given name.
pub fn contains_name<T: Stackable>(list: &[T], name: &str) -> bool {
    find_by_name(list, name).is_some()
}

/// Joins the entries with ", ", or returns "-" for an empty list.
pub fn list_or_none<T: std::fmt::Display>(list: &[T]) -> String {
    if list.is_empty() {
        "-".to_string()
    } else {
        list.iter()
            .map(ToString::to_string)
            .collect::<Vec<_>>()
            .join(", ")
    }
}

/// Default count for JSON files that do not name one.
pub(crate) fn one() -> u32 {
    1
}

/// Implements [`Stackable`] for a struct with `name: String` and `count: u32`.
macro_rules! impl_stackable {
    ($($type:ty),+ $(,)?) => {
        $(
            impl $crate::model::Stackable for $type {
                fn name(&self) -> &str {
                    &self.name
                }

                fn count(&self) -> u32 {
                    self.count
                }

                fn count_mut(&mut self) -> &mut u32 {
                    &mut self.count
                }
            }
        )+
    };
}

pub(crate) use impl_stackable;
