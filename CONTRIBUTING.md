# Contributing

Thanks for helping HowManyMe.

## Report a problem

Open a [GitHub issue](https://github.com/ercancoruh/HowManyMe/issues). This project does not publish a maintainer email.

## Develop

```bash
npm install
npm run dev
```

Before a pull request:

```bash
npm run lint
npm run typecheck
npm run test
```

`npm run data:build` downloads upstream sources and rewrites every country file. Run it only when the dataset change is the point of the pull request.

The MIT license covers the software. Data files keep the terms of their sources. See [NOTICE.md](NOTICE.md).
