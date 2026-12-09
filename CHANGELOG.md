# Changelog

## Unreleased

- Country age bands use the 2023 five-year population series. Smoking, education, height, and marital status follow the selected age.
- Ages under 15 are not asked about marriage or alcohol.
- The country search uses Turkish names when the interface is Turkish.
- The result shows an approximate “1 in N” figure from the displayed count.
- Starting over asks for confirmation. A result link can be copied; the answers live in the address hash and are not sent as a page request.
- Wizard answers are kept in the tab and are no longer written to session storage.
- Theme and language settings use `howmanyme.theme` and `howmanyme.language`.
