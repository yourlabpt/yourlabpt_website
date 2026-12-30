## openspec/specs/<capability>/spec.md

Requirements, in the OpenSpec format. The comment line is what tells the platform which
kind of requirement it is — without it the requirement shows up under **Não Definido**:

```markdown
## Requirements
### Requirement: Iniciar sessão
<!-- yourlab: id=FR-01; type=functional; module=Backend; priority=high -->

O sistema SHALL deixar um cliente entrar com o email e a palavra-passe dele.

_Porque:_ os cupões são de cada cliente, e mais ninguém os pode ver.

_Código:_ src/auth, POST /entrar

#### Scenario: Palavra-passe certa
- **WHEN** o cliente escreve o email e a palavra-passe certos
- **THEN** vê os cupões dele
```

`type` is one of:

| type | Means |
|---|---|
| `stakeholder` | what someone needs (STK) |
| `functional` | what the app does (FR) |
| `non_functional` | how well it must do it — speed, security, limits (RNF) |
| `test_case` | an acceptance case (TC) |
| `undefined` | not decided yet (UQ) |
| `out_of_scope` | deliberately not doing it (OOS) |

The sentence is for people: whoever knows the business understands it at first reading. `_Porque:_` (why it
is needed) and `_Código:_` (where the code does it: folders, functions, addresses) are optional, one line
each. Code is never in the title, the sentence or the scenarios.

`module` and `priority` are optional. Scenarios under a requirement are its acceptance
cases — they are what tests get written from.

One folder per capability, and a fase's features point at those folder names.
