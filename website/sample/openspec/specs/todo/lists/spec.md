# todo/lists Specification

## Purpose

How a user makes, names, and removes lists, and when the app asks first.

## Requirements

### Requirement: Create a list

The app SHALL create a list with the name that the user types.

#### Scenario: Create a list with a name

- **GIVEN** a user with no lists
- **WHEN** the user creates the list "Groceries"
- **THEN** the app shows the empty list "Groceries"

### Requirement: Delete a list

The app SHALL ask before it deletes a list that has open items.

#### Scenario: Delete a list with open items

- **GIVEN** the list "Groceries" with one open item
- **WHEN** the user deletes the list
- **THEN** the app asks the user to confirm
