# COL1A1 UV-Skin Twin

자외선에 의한 피부 노화 디지털 트윈 시뮬레이터입니다. 고등학교 생명과학 수행평가 발표를 위한 교육용 웹 애플리케이션이며, 실제 의학적 진단이나 치료 판단에 사용할 수 없습니다.

## 실행

```bash
npm install
npm run dev
```

## 정적 빌드

```bash
npm run build
```

빌드 결과는 `out/` 폴더에 생성됩니다.

## GitHub Pages 배포

커스텀 도메인은 `biocol1a1.mcv.kr`입니다. GitHub Actions가 `main` 브랜치 push 시 정적 사이트를 빌드하고 Pages에 배포합니다.

DNS에는 `biocol1a1.mcv.kr`의 CNAME 값을 GitHub Pages 주소로 연결해야 합니다.
