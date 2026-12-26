# UniFlow --- Bước 1: Khởi tạo dự án và nền tảng kỹ thuật

> **Trạng thái:** Chưa thực hiện\
> **Mục tiêu:** Tạo bộ khung UniFlow có thể chạy end-to-end ở mức tối
> thiểu: trình duyệt → Next.js → FastAPI → PostgreSQL → FastAPI →
> Next.js → trình duyệt.\
> **Phạm vi tài liệu:** Chỉ thực hiện Bước 1. Chưa xây dựng nghiệp vụ
> AI, quản lý công việc hay thuật toán xếp lịch.

------------------------------------------------------------------------

## 1. Kết quả cần đạt

Kết thúc Bước 1, dự án phải có:

1.  Một repository Git thống nhất cho UniFlow.
2.  Frontend Next.js + TypeScript chạy được.
3.  Backend FastAPI chạy được.
4.  PostgreSQL hoạt động và backend kết nối được.
5.  Frontend gọi thành công API của backend.
6.  Cấu trúc thư mục đủ rõ để phát triển các module sau này.
7.  Tài liệu README hướng dẫn cài đặt và chạy dự án.
8.  Các kiểm tra tối thiểu chứng minh các thành phần đang giao tiếp được
    với nhau.

**Chưa được xem là hoàn thành** nếu chỉ tạo được thư mục hoặc cài được
framework nhưng chưa chạy thử và kiểm tra kết nối.

## 2. Công nghệ được đề xuất

  -----------------------------------------------------------------------
  Thành phần              Công nghệ               Vai trò
  ----------------------- ----------------------- -----------------------
  Frontend                Next.js + TypeScript    Giao diện web và trải
                                                  nghiệm người dùng

  UI styling              Tailwind CSS            Xây dựng giao diện nhất
                                                  quán

  Backend                 Python + FastAPI        API, nghiệp vụ và điều
                                                  phối các module

  Database                PostgreSQL              Lưu người dùng, công
                                                  việc, lịch, sự kiện và
                                                  dữ liệu AI

  ORM                     SQLAlchemy              Làm việc với PostgreSQL
                                                  bằng Python

  Migration               Alembic                 Quản lý thay đổi cấu
                                                  trúc database

  Validation              Pydantic                Kiểm tra dữ liệu đầu
                                                  vào/đầu ra API

  Testing backend         Pytest                  Kiểm thử API và nghiệp
                                                  vụ

  Version control         Git + GitHub            Quản lý mã nguồn và
                                                  lịch sử thay đổi
  -----------------------------------------------------------------------

### 2.1. Vì sao chọn stack này?

-   **Next.js + TypeScript:** phù hợp để xây dựng ứng dụng web có nhiều
    màn hình, component và trạng thái giao diện. TypeScript giúp phát
    hiện nhiều lỗi kiểu dữ liệu sớm.
-   **FastAPI:** tích hợp tự nhiên với hệ sinh thái Python, thuận lợi
    khi triển khai OCR, machine learning, xử lý ngôn ngữ và tối ưu lịch.
-   **PostgreSQL:** phù hợp với dữ liệu có quan hệ rõ ràng như người
    dùng, môn học, deadline, task và calendar event.
-   **SQLAlchemy + Alembic:** giúp tách mô hình dữ liệu khỏi câu lệnh
    SQL thủ công và quản lý tiến hóa schema có kiểm soát.
-   **Modular Monolith:** một backend có các module tách biệt theo
    nghiệp vụ. Cách này đơn giản hơn microservices ở giai đoạn đầu nhưng
    vẫn giữ được ranh giới để mở rộng.

### 2.2. Kiến trúc được chọn

Ở phiên bản đầu, UniFlow sử dụng **Modular Monolith**:

-   Một frontend web.
-   Một backend FastAPI.
-   Một PostgreSQL database.
-   Các module AI và scheduling nằm trong backend nhưng được tách thành
    package riêng.
-   Các module giao tiếp nội bộ thông qua interface/service rõ ràng.

Không nên bắt đầu bằng microservices. Microservices kéo theo nhiều vấn
đề vận hành như service discovery, giao tiếp mạng, xác thực giữa dịch
vụ, logging phân tán, deployment và xử lý lỗi liên dịch vụ. Những chi
phí này chưa cần thiết khi sản phẩm còn đang xác minh nghiệp vụ cốt lõi.

## 3. Phạm vi của Bước 1

### Bao gồm

-   Kiểm tra môi trường phát triển.
-   Tạo repository.
-   Tạo frontend.
-   Tạo backend.
-   Cấu hình biến môi trường.
-   Tạo PostgreSQL database.
-   Cấu hình kết nối backend--database.
-   Tạo API kiểm tra sức khỏe hệ thống.
-   Kết nối frontend--backend.
-   Viết README và kiểm thử.

### Không bao gồm

-   Đăng ký/đăng nhập người dùng.
-   CRUD task, deadline, course hoặc calendar.
-   Upload ảnh/PDF và OCR.
-   Phân loại công việc bằng machine learning.
-   Embedding hoặc semantic duplicate detection.
-   Dự đoán thời gian hoàn thành.
-   Tối ưu lịch bằng OR-Tools.
-   Chatbot hoặc tích hợp Gemini.
-   Triển khai production.

Các chức năng trên thuộc những bước tiếp theo. Không nên đưa chúng vào
Bước 1 vì sẽ làm khó xác định lỗi đến từ môi trường, kiến trúc hay
nghiệp vụ.

------------------------------------------------------------------------

## 4. Kiểm tra môi trường trước khi bắt đầu

Cần xác nhận các công cụ sau đã có trên máy:

  Công cụ      Mục đích                   Lệnh kiểm tra
  ------------ -------------------------- ---------------------------------------------
  Git          Quản lý mã nguồn           `git --version`
  Node.js      Chạy Next.js               `node --version`
  npm          Quản lý package frontend   `npm --version`
  Python       Chạy FastAPI               `python --version` hoặc `python3 --version`
  PostgreSQL   Database                   `psql --version`
  VS Code      IDE đề xuất                Mở ứng dụng

Phiên bản đề xuất:

-   Node.js: bản LTS còn được hỗ trợ.
-   Python: 3.12 hoặc 3.13; chọn một phiên bản và dùng thống nhất trong
    dự án.
-   PostgreSQL: phiên bản ổn định còn được hỗ trợ.
-   Git: phiên bản hiện hành.

Không cần cài lại công cụ nếu máy đã có phiên bản tương thích. Nếu một
lệnh không chạy, cần xác định nguyên nhân là chưa cài đặt hay chưa cấu
hình PATH trước khi tiếp tục.

### 4.1. Tạo thư mục dự án

Chọn một vị trí cố định, dễ tìm và không cần quyền quản trị. Ví dụ trên
Windows:

``` text
D:\Projects\uniflow
```

Trên Linux/macOS có thể dùng:

``` text
~/projects/uniflow
```

Không nên đặt source code trong thư mục đồng bộ đám mây nếu công cụ đồng
bộ có thể khóa file hoặc gây xung đột khi cài dependencies.

------------------------------------------------------------------------

## 5. Tạo repository Git

Tạo repository GitHub tên:

``` text
uniflow
```

Khuyến nghị repository private trong giai đoạn phát triển nếu source
code chưa sẵn sàng công khai.

Nếu tạo repository rỗng trên GitHub, clone về máy:

``` bash
git clone <GITHUB_REPOSITORY_URL>
cd uniflow
```

Nếu tạo thư mục local trước:

``` bash
mkdir uniflow
cd uniflow
git init
```

Không nên khởi tạo README, `.gitignore` và license ở cả local lẫn GitHub
theo hai lịch sử khác nhau nếu chưa quen xử lý merge ban đầu. Chọn một
nơi để khởi tạo trước.

### 5.1. `.gitignore` cấp dự án

Tạo `.gitignore` tại thư mục gốc:

``` gitignore
# Environment variables and secrets
.env
.env.*
!.env.example

# Python
__pycache__/
*.py[cod]
.pytest_cache/
.ruff_cache/
.mypy_cache/
.venv/
venv/

# Node
node_modules/
.next/
out/
dist/
coverage/

# IDE and operating system
.vscode/*
!.vscode/extensions.json
.idea/
.DS_Store
Thumbs.db

# Logs
*.log

# Local database / temporary files
*.sqlite3
.tmp/
temp/
```

Không commit mật khẩu database, API key, access token hoặc file `.env`
thật.

------------------------------------------------------------------------

## 6. Cấu trúc thư mục mục tiêu

Tạo cấu trúc ban đầu như sau:

``` text
uniflow/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── lib/
│   │   └── types/
│   ├── .env.local.example
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes/
│   │   ├── core/
│   │   ├── db/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── repositories/
│   │   ├── services/
│   │   ├── modules/
│   │   │   ├── capture/
│   │   │   ├── organize/
│   │   │   ├── adapt/
│   │   │   └── ai/
│   │   │       ├── ocr/
│   │   │       ├── classification/
│   │   │       ├── embeddings/
│   │   │       └── prediction/
│   │   └── main.py
│   ├── alembic/
│   ├── tests/
│   ├── .env.example
│   └── pyproject.toml
│
├── docs/
├── scripts/
├── .gitignore
└── README.md
```

### 6.1. Trách nhiệm các thư mục

  Thư mục                          Trách nhiệm
  -------------------------------- ------------------------------------------------
  `frontend/src/app`               Route và page của Next.js
  `frontend/src/components`        Component giao diện dùng chung
  `frontend/src/features`          Component và logic theo từng tính năng
  `frontend/src/lib`               API client, tiện ích và cấu hình dùng chung
  `frontend/src/types`             TypeScript types dùng chung
  `backend/app/api`                Khai báo API endpoints
  `backend/app/core`               Cấu hình, security và thành phần nền tảng
  `backend/app/db`                 Engine, session và cấu hình database
  `backend/app/models`             SQLAlchemy models
  `backend/app/schemas`            Pydantic schemas
  `backend/app/repositories`       Truy vấn và thao tác dữ liệu
  `backend/app/services`           Điều phối nghiệp vụ
  `backend/app/modules/capture`    Tiếp nhận dữ liệu đầu vào
  `backend/app/modules/organize`   Phân loại và tổ chức thông tin
  `backend/app/modules/adapt`      Điều chỉnh lịch trình
  `backend/app/modules/ai`         Các thành phần AI chuyên biệt
  `backend/alembic`                Database migrations
  `backend/tests`                  Unit test và integration test
  `docs`                           Tài liệu kiến trúc, API và quyết định kỹ thuật
  `scripts`                        Script hỗ trợ phát triển

Đây là cấu trúc mục tiêu, không phải yêu cầu tạo ngay hàng chục file
rỗng. Chỉ tạo những package cần cho skeleton và mở rộng dần khi triển
khai từng module.

------------------------------------------------------------------------

## 7. Khởi tạo Frontend

Mở terminal tại thư mục gốc `uniflow`, sau đó chạy:

``` bash
npx create-next-app@latest frontend
```

Khi trình khởi tạo hỏi cấu hình, chọn:

-   TypeScript: Yes.
-   ESLint: Yes.
-   Tailwind CSS: Yes.
-   `src/` directory: Yes.
-   App Router: Yes.
-   Import alias: giữ `@/*` nếu không có lý do đổi.

Sau khi tạo xong:

``` bash
cd frontend
npm run dev
```

Mở trình duyệt tại:

``` text
http://localhost:3000
```

Nếu trang Next.js mặc định xuất hiện, frontend đã chạy.

### 7.1. Cấu hình địa chỉ backend

Tạo file:

``` text
frontend/.env.local
```

Nội dung:

``` env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

Tạo file mẫu để commit:

``` text
frontend/.env.local.example
```

Nội dung giống file trên. File `.env.local` thật phải được Git bỏ qua.

Lưu ý: biến có tiền tố `NEXT_PUBLIC_` được đưa vào bundle phía client.
Chỉ đặt URL công khai ở đây, tuyệt đối không đặt secret hoặc database
password.

------------------------------------------------------------------------

## 8. Khởi tạo Backend

Mở terminal thứ hai tại thư mục gốc:

``` bash
cd backend
```

Tạo môi trường ảo:

**Windows PowerShell:**

``` powershell
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**Windows Command Prompt:**

``` bat
py -3.13 -m venv .venv
.venv\Scripts\activate.bat
```

**Linux/macOS:**

``` bash
python3.13 -m venv .venv
source .venv/bin/activate
```

Nếu dùng Python 3.12, thay `3.13` bằng `3.12`. Phiên bản trong lệnh phải
khớp với phiên bản đã chọn cho dự án.

Cài các package nền tảng:

``` bash
python -m pip install --upgrade pip
pip install fastapi "uvicorn[standard]" sqlalchemy alembic "psycopg[binary]" pydantic-settings pytest httpx
```

Lưu dependencies vào file:

``` bash
pip freeze > requirements.txt
```

> Có thể chuyển sang quản lý dependency bằng `pyproject.toml` và uv ở
> bước chuẩn hóa môi trường. Trong Bước 1, điều quan trọng là toàn bộ
> nhóm phát triển có thể tái tạo môi trường từ một file dependency được
> thống nhất. Không nên đồng thời duy trì nhiều nguồn dependency khác
> nhau.

### 8.1. Tạo backend tối thiểu

Tạo file `backend/app/main.py`:

``` python
from fastapi import FastAPI

app = FastAPI(
    title="UniFlow API",
    description="Backend API for UniFlow",
    version="0.1.0",
)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "uniflow-api"}
```

Chạy backend từ thư mục `backend`:

``` bash
uvicorn app.main:app --reload
```

Kiểm tra:

-   API health: `http://localhost:8000/health`
-   Swagger UI: `http://localhost:8000/docs`

Kết quả mong đợi từ `/health`:

``` json
{
  "status": "ok",
  "service": "uniflow-api"
}
```

------------------------------------------------------------------------

## 9. Cấu hình PostgreSQL

Có thể cài PostgreSQL trực tiếp trên máy hoặc chạy bằng Docker. Chọn một
phương án để tránh có nhiều database local gây nhầm lẫn.

### 9.1. Thông tin database đề xuất

  Thuộc tính      Giá trị local đề xuất
  --------------- -----------------------
  Database name   `uniflow_db`
  Username        `uniflow_user`
  Password        Tự đặt, không commit
  Host            `localhost`
  Port            `5432`

Tạo database và user bằng PostgreSQL hoặc công cụ quản trị như pgAdmin.

Ví dụ SQL (thực hiện bằng tài khoản có quyền tạo role/database):

``` sql
CREATE USER uniflow_user WITH PASSWORD 'CHANGE_THIS_PASSWORD';
CREATE DATABASE uniflow_db OWNER uniflow_user;
```

Thay mật khẩu mẫu bằng mật khẩu local của bạn. Không dùng chuỗi mẫu này
trong môi trường production.

### 9.2. Cấu hình biến môi trường backend

Tạo `backend/.env`:

``` env
APP_ENV=development
DATABASE_URL=postgresql+psycopg://uniflow_user:YOUR_PASSWORD@localhost:5432/uniflow_db
```

Tạo `backend/.env.example` với cấu trúc tương tự nhưng không chứa mật
khẩu thật:

``` env
APP_ENV=development
DATABASE_URL=postgresql+psycopg://uniflow_user:CHANGE_ME@localhost:5432/uniflow_db
```

Không commit `backend/.env`.

### 9.3. Tạo cấu hình database

Tạo `backend/app/core/config.py`:

``` python
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
```

Tạo `backend/app/db/session.py`:

``` python
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings

engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
)
```

Tạo `backend/app/db/base.py`:

``` python
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass
```

Ở giai đoạn này chưa cần thiết kế toàn bộ bảng nghiệp vụ. Mục tiêu là
kiểm chứng backend có thể mở kết nối đến PostgreSQL.

### 9.4. Kiểm tra kết nối database

Tạo `backend/app/db/check.py`:

``` python
from sqlalchemy import text

from app.db.session import engine


def check_database_connection() -> bool:
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return True
```

Có thể gọi hàm này trong một endpoint kiểm tra riêng hoặc trong script
kiểm thử. Không nên để endpoint health cơ bản phụ thuộc database nếu
muốn phân biệt tình trạng API và database.

Một cách kiểm tra rõ ràng là tạo endpoint `/health/db`:

``` python
from fastapi import FastAPI, HTTPException
from sqlalchemy import text

from app.db.session import engine

app = FastAPI(
    title="UniFlow API",
    version="0.1.0",
)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "uniflow-api"}


@app.get("/health/db")
def database_health_check() -> dict[str, str]:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed",
        ) from exc
```

Nếu database chưa chạy hoặc thông tin kết nối sai, `/health/db` phải báo
lỗi phù hợp; không được trả về trạng thái thành công giả.

------------------------------------------------------------------------

## 10. Kết nối Frontend với Backend

Mục tiêu là frontend gọi được endpoint `/health` của FastAPI.

Tạo `frontend/src/lib/api.ts`:

``` typescript
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export async function getApiHealth() {
  const response = await fetch(`${API_BASE_URL}/health`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }

  return response.json() as Promise<{
    status: string;
    service: string;
  }>;
}
```

Trong trang thử nghiệm, gọi hàm này từ Server Component hoặc một client
component phù hợp. Ví dụ đơn giản tại `frontend/src/app/page.tsx`:

``` tsx
import { getApiHealth } from "@/lib/api";

export default async function Home() {
  let apiStatus = "Unavailable";

  try {
    const health = await getApiHealth();
    apiStatus = `${health.status} — ${health.service}`;
  } catch {
    apiStatus = "Cannot connect to backend";
  }

  return (
    <main className="min-h-screen p-8">
      <h1 className="text-3xl font-bold">UniFlow</h1>
      <p className="mt-4">Backend status: {apiStatus}</p>
    </main>
  );
}
```

Với cách gọi từ Server Component, request được thực hiện từ Next.js
server. Vì vậy `localhost:8000` phải truy cập được từ môi trường đang
chạy Next.js.

Nếu sau này gọi API trực tiếp từ browser/client component, cần cấu hình
CORS ở FastAPI cho origin frontend, ví dụ `http://localhost:3000`. Không
bật wildcard origins cùng credentials trong production.

------------------------------------------------------------------------

## 11. Cấu hình CORS khi cần gọi API từ trình duyệt

Nếu frontend gọi trực tiếp backend từ browser, cập nhật
`backend/app/main.py`:

``` python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="UniFlow API",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "uniflow-api"}
```

Chỉ cho phép các origin thực sự cần thiết. Khi deploy, thay origin local
bằng domain frontend chính thức.

------------------------------------------------------------------------

## 12. Kiểm thử Bước 1

Thực hiện lần lượt các kiểm tra sau:

### Test 1 --- Frontend chạy độc lập

``` bash
cd frontend
npm run dev
```

Mở `http://localhost:3000`.

**Pass:** trang UniFlow hiển thị, không có lỗi build nghiêm trọng.

### Test 2 --- Backend chạy độc lập

``` bash
cd backend
uvicorn app.main:app --reload
```

Mở `http://localhost:8000/health`.

**Pass:** API trả JSON có `status: ok`.

### Test 3 --- Swagger UI

Mở `http://localhost:8000/docs`.

**Pass:** Swagger UI hiển thị endpoint health.

### Test 4 --- Database

Đảm bảo PostgreSQL đang chạy, sau đó mở:

``` text
http://localhost:8000/health/db
```

**Pass:** API trả `database: connected`.

### Test 5 --- Frontend gọi Backend

Mở `http://localhost:3000`.

**Pass:** trang hiển thị trạng thái backend lấy từ response thật, không
phải chuỗi hard-code giả lập.

### Test 6 --- Kiểm tra lỗi có chủ đích

Tạm dừng backend rồi tải lại frontend.

**Pass:** frontend hiển thị trạng thái không kết nối được backend, không
làm ứng dụng crash với trang lỗi không kiểm soát.

Khởi động lại backend và kiểm tra lại để xác nhận hệ thống phục hồi.

------------------------------------------------------------------------

## 13. README cấp dự án

Tạo `README.md` tại thư mục gốc. README cần có:

1.  Tên dự án và mô tả ngắn.
2.  Mục tiêu UniFlow.
3.  Kiến trúc tổng quan.
4.  Stack công nghệ.
5.  Cấu trúc thư mục.
6.  Yêu cầu môi trường.
7.  Hướng dẫn cấu hình database.
8.  Hướng dẫn chạy backend.
9.  Hướng dẫn chạy frontend.
10. Các URL kiểm tra.
11. Cách chạy test.
12. Quy tắc bảo vệ secrets.
13. Trạng thái phát triển và các bước tiếp theo.

### 13.1. Lệnh chạy local dự kiến

Mở hai terminal riêng.

**Terminal 1 --- Backend:**

``` bash
cd backend
# Kích hoạt virtual environment trước
uvicorn app.main:app --reload
```

**Terminal 2 --- Frontend:**

``` bash
cd frontend
npm run dev
```

Đường dẫn:

  Thành phần        URL
  ----------------- -----------------------------------
  Frontend          `http://localhost:3000`
  Backend health    `http://localhost:8000/health`
  Database health   `http://localhost:8000/health/db`
  API docs          `http://localhost:8000/docs`

------------------------------------------------------------------------

## 14. Git commit

Sau khi các kiểm tra cơ bản đều thành công:

``` bash
git status
git add .
git commit -m "chore: initialize UniFlow project"
git push -u origin main
```

Nếu nhánh mặc định của repository không phải `main`, dùng đúng tên nhánh
hiện tại.

Không commit:

-   `.env` hoặc `.env.local`.
-   `.venv/`.
-   `node_modules/`.
-   `.next/`.
-   API keys, passwords, tokens.
-   File dữ liệu cá nhân hoặc dữ liệu thử nghiệm nhạy cảm.

------------------------------------------------------------------------

## 15. Definition of Done --- Điều kiện hoàn thành

Đánh dấu hoàn thành từng mục chỉ sau khi đã thực hiện và kiểm chứng:

-   [ ] Đã xác nhận hệ điều hành và môi trường phát triển.
-   [ ] Git hoạt động và repository UniFlow đã được tạo.
-   [ ] `.gitignore` loại trừ secrets và thư mục sinh tự động.
-   [ ] Frontend Next.js + TypeScript khởi động thành công.
-   [ ] Backend FastAPI khởi động thành công.
-   [ ] PostgreSQL database và user đã được tạo.
-   [ ] Backend đọc cấu hình database từ biến môi trường.
-   [ ] Endpoint `/health` trả kết quả đúng.
-   [ ] Endpoint `/health/db` xác nhận kết nối PostgreSQL thật.
-   [ ] Frontend lấy được trạng thái từ backend.
-   [ ] Frontend xử lý được trường hợp backend không hoạt động.
-   [ ] README có hướng dẫn chạy lại từ đầu.
-   [ ] Mã nguồn đã được commit và push lên GitHub.

**Chỉ chuyển sang Bước 2 khi tất cả mục bắt buộc đều đạt.**

## 16. Rủi ro thường gặp và cách xử lý

  ----------------------------------------------------------------------------------
  Vấn đề                             Nguyên nhân thường gặp  Hướng kiểm tra
  ---------------------------------- ----------------------- -----------------------
  `node` hoặc `npm` không được nhận  Chưa cài Node.js hoặc   Kiểm tra cài đặt, mở
  diện                               PATH chưa cập nhật      terminal mới và chạy
                                                             lại lệnh version

  Không kích hoạt được virtual       Sai shell hoặc          Dùng đúng lệnh kích
  environment                        execution policy trên   hoạt cho
                                     PowerShell              PowerShell/CMD/Linux

  `ModuleNotFoundError`              Chạy lệnh sai thư mục   Kiểm tra thư mục hiện
                                     hoặc chưa cài           tại, virtual
                                     dependencies            environment và package

  `psycopg` không import được        Chưa cài driver hoặc    Kiểm tra Python
                                     cài vào Python khác     interpreter đang active
                                                             và cài lại dependency

  `connection refused`               PostgreSQL chưa chạy    Kiểm tra service
                                     hoặc sai port           PostgreSQL và port

  `password authentication failed`   Username/password không Kiểm tra role và
                                     khớp                    `DATABASE_URL`

  Frontend không gọi được backend    Sai URL hoặc backend    Mở trực tiếp endpoint
                                     chưa chạy               `/health`

  CORS error                         Browser gọi backend từ  Kiểm tra
                                     origin chưa được cho    `allow_origins`
                                     phép                    

  Git vô tình theo dõi `.env`        `.gitignore` được thêm  Kiểm tra `git status`;
                                     quá muộn hoặc file đã   bỏ file khỏi index nếu
                                     staged                  cần và thay secret đã
                                                             lộ
  ----------------------------------------------------------------------------------

Không xử lý lỗi bằng cách xóa hàng loạt file cấu hình hoặc cài lại toàn
bộ công cụ khi chưa xác định nguyên nhân.

------------------------------------------------------------------------

## 17. Các quyết định cần chốt trước khi chạy lệnh

Một số lệnh phụ thuộc môi trường thực tế. Trước khi triển khai, cần xác
nhận:

-   Hệ điều hành: Windows, Ubuntu/Linux hay macOS.
-   IDE: VS Code, Cursor hay IDE khác.
-   Python: 3.12 hay 3.13.
-   Node.js: đã cài hay chưa.
-   PostgreSQL: cài trực tiếp hay dùng Docker.
-   GitHub: chưa tạo repository, đã có repository rỗng hay đã có source
    code.

Không cần gửi mật khẩu hoặc API key. Nếu cần chia sẻ lỗi, hãy che thông
tin nhạy cảm trong log và file cấu hình.

## 18. Sau khi hoàn thành Bước 1

Bước 2 sẽ tập trung vào **phân tích và thiết kế dữ liệu nghiệp vụ cốt
lõi của UniFlow**, trước khi triển khai các chức năng:

-   User và profile.
-   Course / subject.
-   Task và deadline.
-   Calendar event.
-   Availability và study preference.
-   Capture source / attachment metadata.
-   Các quan hệ và ràng buộc dữ liệu.

Sau đó mới xây dựng API CRUD, luồng Capture → Organize → Adapt và tích
hợp AI theo từng giai đoạn.

**Nguyên tắc phát triển:** mỗi bước phải có mục tiêu, thay đổi mã nguồn
cụ thể, lệnh chạy, cách kiểm thử và tiêu chí nghiệm thu. Không coi một
chức năng là hoàn thành chỉ vì code đã được viết.
