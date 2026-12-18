# Cell analysis models, drawn / 셀 분석 model 그림책

Representative published models for analysing live-cell microscopy, explained with interactive pictures, in English and Korean:
- **Segmentation**: MARS-Net (2021), Cellpose (2021), Cellpose-SAM (2025)
- **Cell tracking**: u-track (2008) and TrackMate, btrack (2021), Trackastra (2024), Ultrack (2025)
- **Contour tracking**: the mechanical model (2006), unsupervised DL contour tracking (2023), point tracking (RAFT, PIPs, TAP-Vid, TAPIR, CoTracker3)

현미경 live-cell 영상 분석의 대표 발표 model을 움직이는 그림으로 설명한다 (한국어 + English): segmentation, cell tracking, contour tracking.

- Website / 웹사이트: https://15weeks.github.io/cell-analysis/ (Korean / 한국어: https://15weeks.github.io/cell-analysis/index-KR.html)
- Source / 원본 파일: https://github.com/15weeks/cell-analysis

## How the pages work / 읽는 법
- Most figures can be tapped, slid or played with ▶. Green tags mark figures computed with a model's actual rule (or official weights); orange tags mark illustrations whose numbers are not real model values.
- 대부분의 그림은 누르고, 밀고, ▶로 움직인다. 초록 꼬리표 = model의 실제 규칙 (또는 공식 weight)으로 계산한 그림, 주황 꼬리표 = 원리를 보이는 그림 (숫자는 실제 model 값이 아님).
- Every image is a synthetic example made for this site. `tools/make_scene.py` builds the segmentation scene and computes its Cellpose flows (cellpose 4.2.1.1) and the official Cellpose-SAM output on it.
- 영상은 모두 이 site를 위한 합성 예다. `tools/make_scene.py`가 segmentation 장면을 만들고 Cellpose flow (cellpose 4.2.1.1)와 공식 Cellpose-SAM 출력을 계산한다.

## Sources and credits / 출처
- Each page ends with the full citation of the paper it explains. Numbers are taken from those papers; no figure is copied from them.
- page마다 끝에 그 논문의 출처가 있다. 숫자는 논문에서 옮겼고, 논문의 그림은 복사하지 않았다.
- No external library: plain HTML, CSS and JavaScript (`assets/cs.js` for shared helpers).
