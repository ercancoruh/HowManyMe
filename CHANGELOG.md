# Changelog

## Unreleased

- Country age bands use the 2023 five-year population series. Smoking, education, height, and marital status follow the selected age.
- Ages under 15 are not asked about marriage or alcohol.
- The country search uses Turkish names when the interface is Turkish.
- The result shows an approximate “1 in N” figure from the displayed count.
- Starting over asks for confirmation. A result link can be copied; the answers live in the address hash and are not sent as a page request.
- Wizard answers are kept in the tab and are no longer written to session storage.
- Blood type, eye color, hair color, and diet are counted only where a cited country series exists. Countries without that series are not asked the question. Pet ownership is omitted. Phone operating system is not asked.
- Education uses one attainment year and does not invent a missing rung. Sex is the two World Bank shares. Religion names Judaism and keeps folk religions inside the remaining group. Adult height uses the country mean when both sex means are available.
- Alcohol uses WHO abstainers and, in the same year, former drinkers. Smoking uses WHO current tobacco smoking and leaves out smokeless tobacco. Countries missing either series are not asked that question.
- Marital status uses United Nations World Marriage Data 2019 by age and sex when the four legal categories already sum to about 100. Consensual unions are not added to married. Countries without that series are not asked.
- Smoking asks only whether someone smokes now. Former and never are no longer split by a global ratio. Alcohol asks never, former, and current drinking from WHO. The liters formula for rarely, monthly, and weekly is gone.
- Marital status keeps living together as its own answer when World Marriage Data published it. Married still means legal marriage only. Liechtenstein's religion uses the 2020 census where Pew has no series.
- Theme and language settings use `howmanyme.theme` and `howmanyme.language`.
- Ages under 15 are not asked about smoking. A copied result link includes every answer that went into the count, so opening it shows the same number. The share dialog previews a square card in the current theme and language. The calculation note says the exponent also applies when only one answer is selected.
- Education levels a selected age cannot have finished are not offered. A marital status with probability 0 at the selected age is not offered. A single certain answer is not asked.
- Alcohol is not asked when the series leaves a single answer at probability 1. Pew religion files are checksummed in the source lock, and the citation names the 2025 publication together with the 2020 round. The quality report counts an NCD-RisC height mean as a real source.
