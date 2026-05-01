# LearniQ Copilot Instructions

## Project Overview
LearniQ is a comprehensive coding education platform with secure code execution capabilities. The system consists of multiple interconnected services organized into distinct pillars, providing an interactive learning environment for students and comprehensive management tools for educators.

## Architecture & Tech Stack

### Frontend
- **Framework**: Next.js 14+ (App Router) with TypeScript
- **Styling**: Tailwind CSS with shadcn/ui components
- **State Management**: React Context API + Server Components (or Zustand for complex client state)
- **Forms**: React Hook Form with Zod validation
- **Code Editor**: Monaco Editor (VS Code editor)
- **API Client**: Native fetch with Next.js server actions
- **Authentication**: NextAuth.js (Auth.js) with JWT strategy
- **Key Features**: 
  - Server-side rendering for SEO and performance
  - Authentication with role-based access (student/teacher/admin)
  - Interactive dashboards with real-time updates
  - Assignment management (create, edit, submit, grade)
  - Integrated code editor with syntax highlighting
  - Live code execution with output display
  - Progress tracking and analytics
  - Responsive design for mobile and desktop

### Backend (User API)
- **Runtime**: Node.js with Express
- **Language**: TypeScript
- **Authentication**: JWT tokens with httpOnly cookies
- **Password Hashing**: bcrypt (12 rounds minimum)
- **Database ORM**: Prisma with PostgreSQL
- **Validation**: Zod schemas
- **Security**: helmet, cors, express-rate-limit, express-validator
- **API Documentation**: Swagger/OpenAPI 3.0
- **Key Endpoints**: 
  - `/api/auth/*` - Authentication (login, register, logout, refresh)
  - `/api/users/*` - User management
  - `/api/assignments/*` - Assignment CRUD operations
  - `/api/submissions/*` - Code submission and grading
  - `/api/analytics/*` - Progress and performance metrics
  - `/api/admin/*` - Administrative functions

### Code Execution API
- **Framework**: Python 3.11+ with FastAPI
- **Containerization**: Docker for isolated execution environments
- **Async Runtime**: asyncio for concurrent execution handling
- **Security**: 
  - Resource limits (CPU, memory, execution time)
  - Network isolation (no internet access)
  - Read-only filesystems
  - No root privileges
  - Syscall filtering with seccomp
- **Supported Languages**: Python, JavaScript/Node.js, C++, Java, Go (extensible architecture)
- **Key Features**: 
  - Sandboxed code execution in Docker containers
  - Test case validation with multiple inputs
  - Stdout/stderr/exit code capture
  - Memory and CPU usage monitoring
  - Execution queue management
  - Rate limiting per user/IP

### Database
- **Primary**: PostgreSQL 15+ (ACID compliance, reliability)
- **Schema Management**: Prisma migrations
- **Connection Pooling**: PgBouncer in production
- **Backup Strategy**: Daily automated backups with point-in-time recovery
- **Key Entities**:
  - **Users**: id, email, passwordHash, name, role, createdAt, updatedAt, deletedAt
  - **Assignments**: id, title, description, difficulty, language, starterCode, testCases, createdBy, dueDate, createdAt, updatedAt
  - **Submissions**: id, userId, assignmentId, code, language, status, result, executionTime, memoryUsed, score, feedback, submittedAt
  - **TestCases**: id, assignmentId, input, expectedOutput, isHidden, points, timeLimit
  - **Analytics**: id, userId, assignmentId, timeSpent, attemptsCount, lastAttemptAt, completedAt
  - **Sessions**: id, userId, token, expiresAt, createdAt

### Caching Layer (Optional but Recommended)
- **Technology**: Redis 7+
- **Use Cases**:
  - Session storage
  - Rate limiting counters
  - Cached assignment lists
  - Leaderboard data
  - Code execution queue

## Code Style & Conventions

### General Principles
- **TypeScript First**: Use TypeScript everywhere; avoid `any` type
- **Type Safety**: Enable strict mode in tsconfig.json
- **Functional Programming**: Prefer pure functions and immutability
- **Error Handling**: Always handle errors explicitly; no silent failures
- **Comments**: Write self-documenting code; comments explain "why", not "what"
- **DRY Principle**: Don't Repeat Yourself - extract reusable logic
- **SOLID Principles**: Single responsibility, dependency injection
- **Maximum Line Length**: 100 characters
- **Formatting**: Prettier with 2-space indentation
- **Linting**: ESLint with recommended rules + custom security rules

### Naming Conventions
- **Files & Folders**: 
  - kebab-case for utilities (e.g., `auth-utils.ts`)
  - PascalCase for components (e.g., `UserDashboard.tsx`)
  - Lowercase for routes (e.g., `app/dashboard/page.tsx`)
- **React Components**: PascalCase (e.g., `AssignmentCard`, `CodeEditor`)
- **Functions & Variables**: camelCase (e.g., `getUserById`, `isAuthenticated`)
- **Constants**: UPPER_SNAKE_CASE (e.g., `MAX_EXECUTION_TIME`, `API_BASE_URL`)
- **Interfaces & Types**: 
  - PascalCase with descriptive names (e.g., `UserProfile`, `AssignmentFormData`)
  - Prefix interfaces with `I` only when distinguishing from classes
- **Enums**: PascalCase for enum name, UPPER_SNAKE_CASE for values
```typescript
  enum UserRole {
    STUDENT = 'STUDENT',
    TEACHER = 'TEACHER',
    ADMIN = 'ADMIN'
  }
```
- **Database Models**: PascalCase singular (e.g., `User`, `Assignment`)
- **API Routes**: kebab-case, RESTful conventions (e.g., `/api/assignments/:id`)

### Project Structure
```
learniq/
├── frontend/                        # Next.js application
│   ├── app/                        # App router directory
│   │   ├── (auth)/                # Route group for auth pages
│   │   │   ├── login/
│   │   │   └── register/
│   │   ├── (dashboard)/           # Route group for protected pages
│   │   │   ├── layout.tsx
│   │   │   ├── student/
│   │   │   ├── teacher/
│   │   │   └── admin/
│   │   ├── api/                   # API routes (if not using separate backend)
│   │   │   ├── auth/
│   │   │   └── trpc/             # tRPC endpoints (optional)
│   │   ├── assignments/
│   │   │   ├── [id]/
│   │   │   │   ├── page.tsx
│   │   │   │   └── edit/
│   │   │   └── new/
│   │   ├── layout.tsx             # Root layout
│   │   ├── page.tsx               # Home page
│   │   └── globals.css
│   ├── components/                # Reusable components
│   │   ├── ui/                    # shadcn/ui components
│   │   ├── forms/                 # Form components
│   │   ├── layout/                # Layout components (Navbar, Sidebar)
│   │   ├── editors/               # Code editor components
│   │   └── analytics/             # Analytics/chart components
│   ├── lib/                       # Utility functions and configurations
│   │   ├── api-client.ts         # API client setup
│   │   ├── auth.ts               # Auth configuration
│   │   ├── utils.ts              # Helper functions
│   │   └── validations/          # Zod schemas
│   ├── hooks/                     # Custom React hooks
│   │   ├── use-user.ts
│   │   ├── use-assignments.ts
│   │   └── use-code-execution.ts
│   ├── types/                     # TypeScript type definitions
│   │   ├── user.ts
│   │   ├── assignment.ts
│   │   └── submission.ts
│   ├── contexts/                  # React Context providers
│   │   ├── auth-context.tsx
│   │   └── theme-context.tsx
│   ├── actions/                   # Server actions
│   │   ├── auth-actions.ts
│   │   ├── assignment-actions.ts
│   │   └── submission-actions.ts
│   ├── middleware.ts              # Next.js middleware for auth
│   ├── next.config.js
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   └── package.json
│
├── user-api/                      # Express backend
│   ├── src/
│   │   ├── controllers/           # Request handlers
│   │   │   ├── auth.controller.ts
│   │   │   ├── user.controller.ts
│   │   │   ├── assignment.controller.ts
│   │   │   └── submission.controller.ts
│   │   ├── services/              # Business logic layer
│   │   │   ├── auth.service.ts
│   │   │   ├── user.service.ts
│   │   │   ├── assignment.service.ts
│   │   │   └── code-execution.service.ts
│   │   ├── models/                # Prisma models (generated)
│   │   ├── routes/                # Express routes
│   │   │   ├── auth.routes.ts
│   │   │   ├── user.routes.ts
│   │   │   ├── assignment.routes.ts
│   │   │   └── index.ts
│   │   ├── middleware/            # Express middleware
│   │   │   ├── auth.middleware.ts
│   │   │   ├── validation.middleware.ts
│   │   │   ├── error.middleware.ts
│   │   │   └── rate-limit.middleware.ts
│   │   ├── utils/                 # Helper functions
│   │   │   ├── jwt.util.ts
│   │   │   ├── password.util.ts
│   │   │   └── logger.util.ts
│   │   ├── types/                 # TypeScript types
│   │   ├── config/                # Configuration files
│   │   │   ├── database.config.ts
│   │   │   ├── auth.config.ts
│   │   │   └── app.config.ts
│   │   ├── prisma/                # Prisma schema and migrations
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   ├── app.ts                 # Express app setup
│   │   └── server.ts              # Server entry point
│   ├── tests/                     # Test files
│   │   ├── unit/
│   │   ├── integration/
│   │   └── e2e/
│   ├── .env.example
│   ├── tsconfig.json
│   ├── package.json
│   └── Dockerfile
│
├── code-execution-api/            # Python FastAPI service
│   ├── app/
│   │   ├── main.py               # FastAPI application
│   │   ├── routers/              # API routers
│   │   │   ├── execute.py
│   │   │   └── health.py
│   │   ├── services/             # Business logic
│   │   │   ├── executor.py
│   │   │   ├── docker_manager.py
│   │   │   └── validator.py
│   │   ├── models/               # Pydantic models
│   │   │   ├── request.py
│   │   │   └── response.py
│   │   ├── utils/                # Utilities
│   │   │   ├── security.py
│   │   │   ├── logger.py
│   │   │   └── sanitizer.py
│   │   └── config/               # Configuration
│   │       └── settings.py
│   ├── dockerfiles/              # Language-specific Dockerfiles
│   │   ├── python.Dockerfile
│   │   ├── node.Dockerfile
│   │   ├── cpp.Dockerfile
│   │   └── java.Dockerfile
│   ├── tests/
│   │   ├── test_executor.py
│   │   └── test_validators.py
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env.example
│
├── docker-compose.yml             # Local development setup
├── docker-compose.prod.yml        # Production setup
├── .github/
│   └── workflows/
│       ├── ci.yml                # CI pipeline
│       └── deploy.yml            # Deployment pipeline
└── README.md
```

## Development Guidelines

### Next.js Specific Patterns

#### Server Components vs Client Components
```typescript
// Server Component (default) - use for data fetching, SEO
// app/assignments/page.tsx
import { getAssignments } from '@/actions/assignment-actions';

export default async function AssignmentsPage() {
  const assignments = await getAssignments();
  
  return (
    <div>
      {assignments.map(assignment => (
        <AssignmentCard key={assignment.id} assignment={assignment} />
      ))}
    </div>
  );
}

// Client Component - use for interactivity, hooks, browser APIs
// components/forms/assignment-form.tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function AssignmentForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();
  
  // Component logic...
}
```

#### Server Actions Pattern
```typescript
// actions/assignment-actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';

export async function createAssignment(formData: FormData) {
  const session = await auth();
  
  if (!session || session.user.role !== 'TEACHER') {
    throw new Error('Unauthorized');
  }
  
  // Validate with Zod
  const data = assignmentSchema.parse({
    title: formData.get('title'),
    description: formData.get('description'),
    // ...
  });
  
  const assignment = await prisma.assignment.create({
    data: {
      ...data,
      createdBy: session.user.id,
    },
  });
  
  revalidatePath('/assignments');
  return assignment;
}
```

#### API Routes (when needed)
```typescript
// app/api/execute/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { executeCode } from '@/lib/code-execution';

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const body = await request.json();
    const result = await executeCode(body);
    
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
```

#### Middleware for Authentication
```typescript
// middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

export async function middleware(request: NextRequest) {
  const token = await getToken({ 
    req: request,
    secret: process.env.NEXTAUTH_SECRET 
  });
  
  const isAuthPage = request.nextUrl.pathname.startsWith('/login') ||
                     request.nextUrl.pathname.startsWith('/register');
  
  const isProtectedPage = request.nextUrl.pathname.startsWith('/dashboard') ||
                          request.nextUrl.pathname.startsWith('/assignments');
  
  if (isProtectedPage && !token) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  
  if (isAuthPage && token) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }
  
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
```

### When Writing New Features

#### Step-by-Step Process
1. **Define Types First**
```typescript
   // types/assignment.ts
   export interface Assignment {
     id: string;
     title: string;
     description: string;
     difficulty: 'EASY' | 'MEDIUM' | 'HARD';
     language: string;
     starterCode: string;
     testCases: TestCase[];
     createdBy: string;
     createdAt: Date;
     updatedAt: Date;
   }
   
   export interface TestCase {
     id: string;
     input: string;
     expectedOutput: string;
     isHidden: boolean;
     points: number;
   }
```

2. **Update Database Schema**
```prisma
   // prisma/schema.prisma
   model Assignment {
     id          String   @id @default(cuid())
     title       String
     description String   @db.Text
     difficulty  Difficulty
     language    String
     starterCode String   @db.Text
     testCases   TestCase[]
     createdBy   String
     creator     User     @relation(fields: [createdBy], references: [id])
     createdAt   DateTime @default(now())
     updatedAt   DateTime @updatedAt
   }
   
   enum Difficulty {
     EASY
     MEDIUM
     HARD
   }
```
   
   Then run: `npx prisma migrate dev --name add_assignments`

3. **Create Validation Schema**
```typescript
   // lib/validations/assignment.ts
   import { z } from 'zod';
   
   export const assignmentSchema = z.object({
     title: z.string().min(3).max(100),
     description: z.string().min(10).max(5000),
     difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
     language: z.string(),
     starterCode: z.string(),
     testCases: z.array(z.object({
       input: z.string(),
       expectedOutput: z.string(),
       isHidden: z.boolean(),
       points: z.number().min(0),
     })).min(1),
   });
```

4. **Build Backend Service**
```typescript
   // user-api/src/services/assignment.service.ts
   import { prisma } from '../config/database';
   
   export class AssignmentService {
     async create(data: CreateAssignmentDTO) {
       return await prisma.assignment.create({
         data: {
           ...data,
           testCases: {
             create: data.testCases,
           },
         },
         include: {
           testCases: true,
           creator: {
             select: { id: true, name: true, email: true },
           },
         },
       });
     }
     
     async findById(id: string) {
       const assignment = await prisma.assignment.findUnique({
         where: { id },
         include: {
           testCases: true,
           creator: true,
         },
       });
       
       if (!assignment) {
         throw new Error('Assignment not found');
       }
       
       return assignment;
     }
     
     // Additional methods...
   }
```

5. **Create API Controller**
```typescript
   // user-api/src/controllers/assignment.controller.ts
   import { Request, Response } from 'express';
   import { AssignmentService } from '../services/assignment.service';
   
   export class AssignmentController {
     private service = new AssignmentService();
     
     create = async (req: Request, res: Response) => {
       try {
         const assignment = await this.service.create(req.body);
         res.status(201).json({
           success: true,
           data: assignment,
         });
       } catch (error) {
         res.status(400).json({
           success: false,
           error: error.message,
         });
       }
     };
     
     // Additional methods...
   }
```

6. **Add Routes with Middleware**
```typescript
   // user-api/src/routes/assignment.routes.ts
   import { Router } from 'express';
   import { AssignmentController } from '../controllers/assignment.controller';
   import { authenticate } from '../middleware/auth.middleware';
   import { validateRequest } from '../middleware/validation.middleware';
   import { assignmentSchema } from '../validations/assignment.validation';
   
   const router = Router();
   const controller = new AssignmentController();
   
   router.post(
     '/',
     authenticate,
     validateRequest(assignmentSchema),
     controller.create
   );
   
   router.get('/:id', authenticate, controller.findById);
   
   export default router;
```

7. **Implement Frontend Components**
```typescript
   // components/forms/assignment-form.tsx
   'use client';
   
   import { useForm } from 'react-hook-form';
   import { zodResolver } from '@hookform/resolvers/zod';
   import { assignmentSchema } from '@/lib/validations/assignment';
   import { createAssignment } from '@/actions/assignment-actions';
   
   export function AssignmentForm() {
     const { register, handleSubmit, formState: { errors } } = useForm({
       resolver: zodResolver(assignmentSchema),
     });
     
     const onSubmit = async (data) => {
       try {
         await createAssignment(data);
         // Handle success
       } catch (error) {
         // Handle error
       }
     };
     
     return (
       <form onSubmit={handleSubmit(onSubmit)}>
         {/* Form fields */}
       </form>
     );
   }
```

8. **Write Tests**
```typescript
   // user-api/tests/integration/assignment.test.ts
   import request from 'supertest';
   import app from '../../src/app';
   import { prisma } from '../../src/config/database';
   
   describe('Assignment API', () => {
     let authToken: string;
     
     beforeAll(async () => {
       // Setup test database and get auth token
     });
     
     afterAll(async () => {
       await prisma.$disconnect();
     });
     
     describe('POST /api/assignments', () => {
       it('should create assignment with valid data', async () => {
         const response = await request(app)
           .post('/api/assignments')
           .set('Authorization', `Bearer ${authToken}`)
           .send({
             title: 'Test Assignment',
             description: 'Test description',
             // ...
           });
         
         expect(response.status).toBe(201);
         expect(response.body.success).toBe(true);
         expect(response.body.data.title).toBe('Test Assignment');
       });
       
       it('should return 401 without authentication', async () => {
         const response = await request(app)
           .post('/api/assignments')
           .send({});
         
         expect(response.status).toBe(401);
       });
     });
   });
```

9. **Update Documentation**
   - Add API endpoint to Swagger/OpenAPI spec
   - Update README if new dependencies added
   - Add JSDoc comments to public functions

### Security Requirements

#### Authentication & Authorization
```typescript
// Never trust client input - always verify on server
// user-api/src/middleware/auth.middleware.ts
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET!);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

export const authorize = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  };
};
```

#### Password Security
```typescript
// user-api/src/utils/password.util.ts
import bcrypt from 'bcrypt';

const SALT_ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
  return await bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return await bcrypt.compare(password, hash);
}

// Validation
export function isStrongPassword(password: string): boolean {
  // At least 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char
  const strongRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
  return strongRegex.test(password);
}
```

#### Input Validation & Sanitization
```typescript
// Always validate on both client and server
// lib/validations/common.ts
import { z } from 'zod';

export const emailSchema = z.string().email().toLowerCase().trim();

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain uppercase letter')
  .regex(/[a-z]/, 'Password must contain lowercase letter')
  .regex(/\d/, 'Password must contain number')
  .regex(/[@$!%*?&]/, 'Password must contain special character');

// Sanitize user input to prevent XSS
export function sanitizeInput(input: string): string {
  return input
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .trim();
}
```

#### Code Execution Security
```python
# code-execution-api/app/services/executor.py
import docker
import json
import asyncio
from datetime import datetime, timedelta

class CodeExecutor:
    # CRITICAL: These limits prevent resource abuse
    EXECUTION_LIMITS = {
        'timeout': 1,  # seconds
        'memory': '128m',
        'cpu_quota': 50000,  # 50% of one CPU core
        'network_mode': 'none',  # No network access
        'read_only': True,
        'security_opt': ['no-new-privileges'],
        'cap_drop': ['ALL'],  # Drop all capabilities
    }
    
    # Dangerous patterns to block
    BLOCKED_PATTERNS = [
        'import os',
        'import sys',
        'import subprocess',
        '__import__',
        'eval(',
        'exec(',
        'compile(',
        'open(',
        'file(',
    ]
    
    async def execute_code(self, code: str, language: str, test_cases: list):
        # Validate code doesn't contain dangerous patterns
        if self._contains_dangerous_code(code):
            return {
                'success': False,
                'error': 'Code contains forbidden operations'
            }
        
        # Create isolated container
        client = docker.from_env()
        
        try:
            container = client.containers.run(
                image=f'learniq-{language}:latest',
                command=self._get_command(language, code),
                detach=True,
                remove=True,
                **self.EXECUTION_LIMITS
            )
            
            # Wait for execution with timeout
            result = await asyncio.wait_for(
                self._wait_for_container(container),
                timeout=self.EXECUTION_LIMITS['timeout']
            )
            
            return result
            
        except asyncio.TimeoutError:
            container.kill()
            return {
                'success': False,
                'error': 'Execution timeout exceeded'
            }
        except Exception as e:
            return {
                'success': False,
                'error': str(e)
            }
    
    def _contains_dangerous_code(self, code: str) -> bool:
        code_lower = code.lower()
        return any(pattern in code_lower for pattern in self.BLOCKED_PATTERNS)
```

#### SQL Injection Prevention
```typescript
// ALWAYS use Prisma ORM - it prevents SQL injection by default
// NEVER concatenate user input into raw SQL queries

// ✅ GOOD - Using Prisma
const user = await prisma.user.findUnique({
  where: { email: userEmail }
});

// ✅ GOOD - Even with raw queries, use parameterization
const users = await prisma.$queryRaw`
  SELECT * FROM users WHERE email = ${userEmail}
`;

// ❌ BAD - Never do this
const users = await prisma.$queryRawUnsafe(
  `SELECT * FROM users WHERE email = '${userEmail}'`
);
```

#### Rate Limiting
```typescript
// user-api/src/middleware/rate-limit.middleware.ts
import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import Redis from 'ioredis';

const redis = new Redis(process.env.REDIS_URL);

// General API rate limiting
export const generalLimiter = rateLimit({
  store: new RedisStore({
    client: redis,
    prefix: 'rl:general:',
  }),
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per window
  message: 'Too many requests, please try again later',
});

// Stricter limit for authentication endpoints
export const authLimiter = rateLimit({
  store: new RedisStore({
    client: redis,
    prefix: 'rl:auth:',
  }),
  windowMs: 15 * 60 * 1000,
  max: 5, // Only 5 login attempts per 15 minutes
  message: 'Too many login attempts, please try again later',
  skipSuccessfulRequests: true, // Don't count successful logins
});

// Very strict limit for code execution
export const executionLimiter = rateLimit({
  store: new RedisStore({
    client: redis,
    prefix: 'rl:exec:',
  }),
  windowMs: 60 * 1000, // 1 minute
  max: 10, // Only 10 executions per minute
  message: 'Execution rate limit exceeded',
});
```

#### CORS Configuration
```typescript
// user-api/src/app.ts
import cors from 'cors';

const corsOptions = {
  origin: process.env.NODE_ENV === 'production'
    ? ['https://learniq.com', 'https://www.learniq.com']
    : ['http://localhost:3000', 'http://localhost:5173'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400, // 24 hours
};

app.use(cors(corsOptions));
```

#### Environment Variables Security
```typescript
// Never commit .env files
// Never log sensitive environment variables
// Use strong secrets (at least 32 characters for JWT_SECRET)

// user-api/src/config/app.config.ts
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production']),
  PORT: z.string().transform(Number),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string(),
  REDIS_URL: z.string().url().optional(),
  CODE_EXECUTION_API_URL: z.string().url(),
});

export const config = envSchema.parse(process.env);
```

### Error Handling

#### Standard Error Response Format
```typescript
// types/api.ts
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, any>;
  };
  meta?: {
    timestamp: string;
    requestId: string;
  };
}
```

#### Error Middleware (Express)
```typescript
// user-api/src/middleware/error.middleware.ts
import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { logger } from '../utils/logger.util';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: any
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const errorHandler = (
  error: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const requestId = req.headers['x-request-id'] as string;
  
  // Log error with context
  logger.error('Request error', {
    requestId,
    error: error.message,
    stack: error.stack,
    url: req.url,
    method: req.method,
    userId: req.user?.id,
  });
  
  // Handle known errors
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId,
      },
    });
  }
  
  // Handle Zod validation errors
  if (error instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: error.errors,
      },
    });
  }
  
  // Handle Prisma errors
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return res.status(409).json({
        success: false,
        error: {
          code: 'DUPLICATE_ERROR',
          message: 'Resource already exists',
        },
      });
    }
  }
  
  // Default error response (don't leak internal details in production)
  const message = process.env.NODE_ENV === 'production'
    ? 'Internal server error'
    : error.message;
  
  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message,
    },
  });
};
```

#### Error Handling in Next.js
```typescript
// app/error.tsx
'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log error to monitoring service
    console.error('Application error:', error);
  }, [error]);
  
  return (
    <div className="flex min-h-screen flex-col items-center justify-center">
      <h2 className="text-2xl font-bold">Something went wrong!</h2>
      <p className="mt-2 text-gray-600">{error.message}</p>
      <Button onClick={reset} className="mt-4">
        Try again
      </Button>
    </div>
  );
}

// app/not-found.tsx
export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center">
      <h2 className="text-2xl font-bold">404 - Page Not Found</h2>
      <p className="mt-2 text-gray-600">
        The page you're looking for doesn't exist.
      </p>
    </div>
  );
}
```

### Database Patterns

#### Using Prisma Effectively
```typescript
// Always use transactions for multi-step operations
import { prisma } from '@/lib/prisma';

// ✅ GOOD - Using transaction
async function submitAssignment(userId: string, assignmentId: string, code: string) {
  return await prisma.$transaction(async (tx) => {
    // Create submission
    const submission = await tx.submission.create({
      data: {
        userId,
        assignmentId,
        code,
        status: 'PENDING',
      },
    });
    
    // Update analytics
    await tx.analytics.upsert({
      where: {
        userId_assignmentId: { userId, assignmentId },
      },
      update: {
        attemptsCount: { increment: 1 },
        lastAttemptAt: new Date(),
      },
      create: {
        userId,
        assignmentId,
        attemptsCount: 1,
        lastAttemptAt: new Date(),
      },
    });
    
    return submission;
  });
}

// Avoid N+1 queries - use include/select
// ❌ BAD - N+1 query problem
async function getAssignmentsWithSubmissions(userId: string) {
  const assignments = await prisma.assignment.findMany();
  
  for (const assignment of assignments) {
    assignment.submissions = await prisma.submission.findMany({
      where: { assignmentId: assignment.id, userId },
    });
  }
  
  return assignments;
}

// ✅ GOOD - Single query with include
async function getAssignmentsWithSubmissions(userId: string) {
  return await prisma.assignment.findMany({
    include: {
      submissions: {
        where: { userId },
      },
    },
  });
}

// Use pagination for large datasets
async function getSubmissions(page: number = 1, limit: number = 20) {
  const skip = (page - 1) * limit;
  
  const [submissions, total] = await Promise.all([
    prisma.submission.findMany({
      skip,
      take: limit,
      orderBy: { submittedAt: 'desc' },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        assignment: {
          select: { id: true, title: true },
        },
      },
    }),
    prisma.submission.count(),
  ]);
  
  return {
    data: submissions,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
```

#### Soft Deletes
```prisma
// prisma/schema.prisma
model User {
  id        String    @id @default(cuid())
  email     String    @unique
  name      String
  deletedAt DateTime? // Null means not deleted
  
  @@index([deletedAt])
}
```

```typescript
// Implement soft delete
async function softDeleteUser(userId: string) {
  return await prisma.user.update({
    where: { id: userId },
    data: { deletedAt: new Date() },
  });
}

// Exclude soft-deleted records in queries
async function getActiveUsers() {
  return await prisma.user.findMany({
    where: { deletedAt: null },
  });
}
```

### API Response Patterns

#### Consistent Response Structure
```typescript
// lib/api-response.ts
export class ApiResponse {
  static success<T>(data: T, meta?: Record<string, any>) {
    return {
      success: true,
      data,
      meta: {
        timestamp: new Date().toISOString(),
        ...meta,
      },
    };
  }
  
  static error(code: string, message: string, details?: any) {
    return {
      success: false,
      error: {
        code,
        message,
        details,
      },
      meta: {
        timestamp: new Date().toISOString(),
      },
    };
  }
  
  static paginated<T>(
    data: T[],
    page: number,
    limit: number,
    total: number
  ) {
    return {
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
      meta: {
        timestamp: new Date().toISOString(),
      },
    };
  }
}

// Usage in controller
export class AssignmentController {
  async list(req: Request, res: Response) {
    const { page = 1, limit = 20 } = req.query;
    const { data, total } = await this.service.findAll(+page, +limit);
    
    res.json(ApiResponse.paginated(data, +page, +limit, total));
  }
  
  async findById(req: Request, res: Response) {
    const assignment = await this.service.findById(req.params.id);
    
    if (!assignment) {
      return res.status(404).json(
        ApiResponse.error('NOT_FOUND', 'Assignment not found')
      );
    }
    
    res.json(ApiResponse.success(assignment));
  }
}
```

### Testing Requirements

#### Unit Tests
```typescript
// user-api/tests/unit/services/assignment.service.test.ts
import { AssignmentService } from '../../../src/services/assignment.service';
import { prismaMock } from '../../mocks/prisma';

describe('AssignmentService', () => {
  let service: AssignmentService;
  
  beforeEach(() => {
    service = new AssignmentService();
  });
  
  describe('create', () => {
    it('should create assignment with valid data', async () => {
      const mockData = {
        title: 'Test Assignment',
        description: 'Test description',
        difficulty: 'EASY',
        language: 'python',
        starterCode: 'def solution():\n    pass',
        createdBy: 'user-123',
        testCases: [
          { input: '1', expectedOutput: '1', isHidden: false, points: 10 },
        ],
      };
      
      prismaMock.assignment.create.mockResolvedValue({
        id: 'assignment-123',
        ...mockData,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      
      const result = await service.create(mockData);
      
      expect(result.title).toBe(mockData.title);
      expect(prismaMock.assignment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            title: mockData.title,
          }),
        })
      );
    });
    
    it('should throw error with invalid data', async () => {
      prismaMock.assignment.create.mockRejectedValue(
        new Error('Validation failed')
      );
      
      await expect(service.create({} as any)).rejects.toThrow();
    });
  });
});
```

#### Integration Tests
```typescript
// user-api/tests/integration/assignment.test.ts
import request from 'supertest';
import app from '../../src/app';
import { prisma } from '../../src/config/database';
import { generateAuthToken } from '../helpers/auth';

describe('Assignment API Integration Tests', () => {
  let authToken: string;
  let userId: string;
  
  beforeAll(async () => {
    // Create test user
    const user = await prisma.user.create({
      data: {
        email: 'test@example.com',
        name: 'Test User',
        passwordHash: 'hashed_password',
        role: 'TEACHER',
      },
    });
    
    userId = user.id;
    authToken = generateAuthToken(user);
  });
  
  afterAll(async () => {
    // Cleanup
    await prisma.submission.deleteMany();
    await prisma.assignment.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });
  
  describe('POST /api/assignments', () => {
    it('should create assignment with authentication', async () => {
      const response = await request(app)
        .post('/api/assignments')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Integration Test Assignment',
          description: 'Test description',
          difficulty: 'EASY',
          language: 'python',
          starterCode: 'def solution():\n    pass',
          testCases: [
            {
              input: '1',
              expectedOutput: '1',
              isHidden: false,
              points: 10,
            },
          ],
        });
      
      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data.title).toBe('Integration Test Assignment');
      
      // Verify in database
      const assignment = await prisma.assignment.findUnique({
        where: { id: response.body.data.id },
      });
      expect(assignment).toBeTruthy();
    });
    
    it('should return 401 without authentication', async () => {
      const response = await request(app)
        .post('/api/assignments')
        .send({});
      
      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
    
    it('should validate required fields', async () => {
      const response = await request(app)
        .post('/api/assignments')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Test',
          // Missing required fields
        });
      
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
  
  describe('GET /api/assignments/:id', () => {
    let assignmentId: string;
    
    beforeEach(async () => {
      const assignment = await prisma.assignment.create({
        data: {
          title: 'Test Assignment',
          description: 'Test',
          difficulty: 'EASY',
          language: 'python',
          starterCode: 'pass',
          createdBy: userId,
        },
      });
      assignmentId = assignment.id;
    });
    
    it('should retrieve assignment by id', async () => {
      const response = await request(app)
        .get(`/api/assignments/${assignmentId}`)
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(response.status).toBe(200);
      expect(response.body.data.id).toBe(assignmentId);
    });
    
    it('should return 404 for non-existent assignment', async () => {
      const response = await request(app)
        .get('/api/assignments/non-existent-id')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(response.status).toBe(404);
    });
  });
});
```

#### E2E Tests (Playwright)
```typescript
// frontend/tests/e2e/assignment-submission.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Assignment Submission Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Login as student
    await page.goto('/login');
    await page.fill('input[name="email"]', 'student@example.com');
    await page.fill('input[name="password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('/dashboard');
  });
  
  test('should submit code and see results', async ({ page }) => {
    // Navigate to assignment
    await page.goto('/assignments/test-assignment-id');
    
    // Wait for code editor to load
    await page.waitForSelector('.monaco-editor');
    
    // Type code
    await page.click('.monaco-editor');
    await page.keyboard.type('def solution():\n    return "Hello World"');
    
    // Submit code
    await page.click('button:has-text("Run Code")');
    
    // Wait for results
    await page.waitForSelector('[data-testid="execution-result"]');
    
    // Verify results displayed
    const result = await page.textContent('[data-testid="execution-result"]');
    expect(result).toContain('Hello World');
    
    // Check that test cases show pass/fail
    const testResults = await page.$$('[data-testid="test-case-result"]');
    expect(testResults.length).toBeGreaterThan(0);
  });
  
  test('should handle execution errors gracefully', async ({ page }) => {
    await page.goto('/assignments/test-assignment-id');
    await page.waitForSelector('.monaco-editor');
    
    // Type invalid code
    await page.click('.monaco-editor');
    await page.keyboard.type('invalid python code!!!');
    
    await page.click('button:has-text("Run Code")');
    
    // Should show error message
    await page.waitForSelector('[data-testid="error-message"]');
    const error = await page.textContent('[data-testid="error-message"]');
    expect(error).toBeTruthy();
  });
});
```

### Performance Optimization

#### Database Query Optimization
```typescript
// Use indexes for frequently queried fields
// prisma/schema.prisma
model Submission {
  id           String   @id @default(cuid())
  userId       String
  assignmentId String
  submittedAt  DateTime @default(now())
  
  @@index([userId, submittedAt])
  @@index([assignmentId, submittedAt])
  @@index([userId, assignmentId])
}

// Use select to fetch only needed fields
const users = await prisma.user.findMany({
  select: {
    id: true,
    name: true,
    email: true,
    // Don't fetch passwordHash
  },
});

// Use cursor-based pagination for large datasets
async function getSubmissionsWithCursor(cursor?: string, limit: number = 20) {
  return await prisma.submission.findMany({
    take: limit,
    skip: cursor ? 1 : 0,
    cursor: cursor ? { id: cursor } : undefined,
    orderBy: { submittedAt: 'desc' },
  });
}
```

#### Caching with Redis
```typescript
// lib/cache.ts
import Redis from 'ioredis';

const redis = new Redis(process.env.REDIS_URL);

export class CacheService {
  private ttl = 3600; // 1 hour default
  
  async get<T>(key: string): Promise<T | null> {
    const cached = await redis.get(key);
    return cached ? JSON.parse(cached) : null;
  }
  
  async set(key: string, value: any, ttl: number = this.ttl): Promise<void> {
    await redis.setex(key, ttl, JSON.stringify(value));
  }
  
  async delete(key: string): Promise<void> {
    await redis.del(key);
  }
  
  async invalidatePattern(pattern: string): Promise<void> {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  }
}

// Usage in service
export class AssignmentService {
  private cache = new CacheService();
  
  async findById(id: string) {
    // Try cache first
    const cacheKey = `assignment:${id}`;
    const cached = await this.cache.get(cacheKey);
    
    if (cached) {
      return cached;
    }
    
    // Fetch from database
    const assignment = await prisma.assignment.findUnique({
      where: { id },
      include: { testCases: true },
    });
    
    // Cache for future requests
    if (assignment) {
      await this.cache.set(cacheKey, assignment, 1800); // 30 minutes
    }
    
    return assignment;
  }
  
  async update(id: string, data: any) {
    const assignment = await prisma.assignment.update({
      where: { id },
      data,
    });
    
    // Invalidate cache
    await this.cache.delete(`assignment:${id}`);
    
    return assignment;
  }
}
```

#### Next.js Performance
```typescript
// Use dynamic imports for large components
import dynamic from 'next/dynamic';

const CodeEditor = dynamic(() => import('@/components/editors/code-editor'), {
  loading: () => <div>Loading editor...</div>,
  ssr: false, // Don't render on server if using browser APIs
});

// Optimize images
import Image from 'next/image';

export function UserAvatar({ src }: { src: string }) {
  return (
    <Image
      src={src}
      alt="User avatar"
      width={40}
      height={40}
      className="rounded-full"
      priority={false} // Only set priority for above-the-fold images
    />
  );
}

// Use React.memo for expensive components
import { memo } from 'react';

export const AssignmentCard = memo(function AssignmentCard({ 
  assignment 
}: { 
  assignment: Assignment 
}) {
  return (
    <div>
      {/* Component content */}
    </div>
  );
});

// Implement virtual scrolling for long lists
import { useVirtualizer } from '@tanstack/react-virtual';

export function SubmissionList({ submissions }: { submissions: Submission[] }) {
  const parentRef = useRef<HTMLDivElement>(null);
  
  const virtualizer = useVirtualizer({
    count: submissions.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 100,
  });
  
  return (
    <div ref={parentRef} style={{ height: '600px', overflow: 'auto' }}>
      <div style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(item => (
          <div
            key={item.key}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: `${item.size}px`,
              transform: `translateY(${item.start}px)`,
            }}
          >
            <SubmissionCard submission={submissions[item.index]} />
          </div>
        ))}
      </div>
    </div>
  );
}
```

## Environment Variables

### Frontend (.env.local)
```bash
# Next.js specific
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_CODE_EXECUTION_URL=http://localhost:8000

# NextAuth.js
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your-nextauth-secret-min-32-chars

# Optional
NEXT_PUBLIC_ENABLE_ANALYTICS=false
NEXT_PUBLIC_SENTRY_DSN=
```

### User API (.env)
```bash
# Server
NODE_ENV=development
PORT=4000
API_URL=http://localhost:4000

# Database
DATABASE_URL=postgresql://postgres:password@localhost:5432/learniq

# Authentication
JWT_SECRET=your-jwt-secret-min-32-chars-long
JWT_EXPIRES_IN=7d
JWT_REFRESH_SECRET=your-refresh-secret-min-32-chars
JWT_REFRESH_EXPIRES_IN=30d

# Security
CORS_ORIGIN=http://localhost:3000
BCRYPT_ROUNDS=12

# External Services
CODE_EXECUTION_API_URL=http://localhost:8000
REDIS_URL=redis://localhost:6379

# Email (for notifications)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# Monitoring
SENTRY_DSN=
LOG_LEVEL=debug
```

### Code Execution API (.env)
```bash
# Server
PORT=8000
ENVIRONMENT=development

# Execution Limits
MAX_CONCURRENT_EXECUTIONS=10
DEFAULT_TIMEOUT=1
MAX_MEMORY=128m
MAX_CPU_QUOTA=50000

# Supported Languages
ALLOWED_LANGUAGES=python,javascript,cpp,java,go

# Docker
DOCKER_HOST=unix:///var/run/docker.sock

# Security
EXECUTION_QUEUE_SIZE=100
RATE_LIMIT_PER_MINUTE=10
```

## Git Workflow

### Branch Naming Convention
- `feature/` - New features (e.g., `feature/assignment-templates`)
- `fix/` - Bug fixes (e.g., `fix/authentication-redirect`)
- `refactor/` - Code refactoring (e.g., `refactor/database-queries`)
- `docs/` - Documentation (e.g., `docs/api-endpoints`)
- `test/` - Test additions (e.g., `test/submission-flow`)
- `chore/` - Maintenance (e.g., `chore/update-dependencies`)

### Commit Message Format (Conventional Commits)
```
<type>(<scope>): <subject>

<body>

<footer>
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`

Examples:
```
feat(assignments): add support for multiple test cases

- Allow teachers to add multiple test cases per assignment
- Validate all test cases before saving
- Display test case results in submission view

Closes #123
```

```
fix(auth): resolve token expiration issue

The JWT tokens were expiring too quickly due to incorrect
time calculation in the auth middleware.

Fixes #456
```

### Pull Request Requirements
- [ ] All tests passing (unit + integration + E2E)
- [ ] Code reviewed by at least one team member
- [ ] No console.log or debugging statements
- [ ] Documentation updated if needed
- [ ] No merge conflicts
- [ ] Branch is up to date with main
- [ ] CI/CD pipeline passes

## Deployment

### Docker Setup

#### Frontend Dockerfile
```dockerfile
# frontend/Dockerfile
FROM node:20-alpine AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED 1

RUN npm run build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public

# Set the correct permission for prerender cache
RUN mkdir .next
RUN chown nextjs:nodejs .next

# Automatically leverage output traces to reduce image size
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000

CMD ["node", "server.js"]
```

#### User API Dockerfile
```dockerfile
# user-api/Dockerfile
FROM node:20-alpine AS base

# Install dependencies
FROM base AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

# Build TypeScript
FROM base AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
RUN npx prisma generate

# Production
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 apiuser

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package*.json ./

USER apiuser

EXPOSE 4000

CMD ["npm", "run", "start:prod"]
```

#### Code Execution API Dockerfile
```dockerfile
# code-execution-api/Dockerfile
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    docker.io \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application
COPY . .

# Create non-root user
RUN useradd -m -u 1001 apiuser
USER apiuser

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

#### Docker Compose
```yaml
# docker-compose.yml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: password
      POSTGRES_DB: learniq
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5

  user-api:
    build:
      context: ./user-api
      dockerfile: Dockerfile
    ports:
      - "4000:4000"
    environment:
      - NODE_ENV=development
      - DATABASE_URL=postgresql://postgres:password@postgres:5432/learniq
      - REDIS_URL=redis://redis:6379
      - JWT_SECRET=dev-secret-change-in-production
      - CODE_EXECUTION_API_URL=http://code-execution-api:8000
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    volumes:
      - ./user-api:/app
      - /app/node_modules

  code-execution-api:
    build:
      context: ./code-execution-api
      dockerfile: Dockerfile
    ports:
      - "8000:8000"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - ./code-execution-api:/app
    environment:
      - ENVIRONMENT=development
      - MAX_CONCURRENT_EXECUTIONS=10

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    ports:
      - "3000:3000"
    environment:
      - NEXT_PUBLIC_API_URL=http://localhost:4000
      - NEXT_PUBLIC_CODE_EXECUTION_URL=http://localhost:8000
      - NEXTAUTH_URL=http://localhost:3000
      - NEXTAUTH_SECRET=dev-secret-change-in-production
    depends_on:
      - user-api
    volumes:
      - ./frontend:/app
      - /app/node_modules
      - /app/.next

volumes:
  postgres_data:
  redis_data:
```

### CI/CD Pipeline (GitHub Actions)

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  test-frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'
          cache: 'npm'
          cache-dependency-path: frontend/package-lock.json
      
      - name: Install dependencies
        working-directory: ./frontend
        run: npm ci
      
      - name: Run linter
        working-directory: ./frontend
        run: npm run lint
      
      - name: Run type check
        working-directory: ./frontend
        run: npm run type-check
      
      - name: Run tests
        working-directory: ./frontend
        run: npm run test
      
      - name: Build
        working-directory: ./frontend
        run: npm run build

  test-user-api:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: test
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 5432:5432
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'
          cache: 'npm'
          cache-dependency-path: user-api/package-lock.json
      
      - name: Install dependencies
        working-directory: ./user-api
        run: npm ci
      
      - name: Run linter
        working-directory: ./user-api
        run: npm run lint
      
      - name: Run type check
        working-directory: ./user-api
        run: npm run type-check
      
      - name: Run Prisma migrations
        working-directory: ./user-api
        run: npx prisma migrate deploy
        env:
          DATABASE_URL: postgresql://postgres:postgres@localhost:5432/test
      
      - name: Run tests
        working-directory: ./user-api
        run: npm run test:ci
        env:
          DATABASE_URL: postgresql://postgres:postgres@localhost:5432/test
          JWT_SECRET: test-secret
      
      - name: Build
        working-directory: ./user-api
        run: npm run build

  test-code-execution:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Python
        uses: actions/setup-python@v4
        with:
          python-version: '3.11'
      
      - name: Install dependencies
        working-directory: ./code-execution-api
        run: |
          python -m pip install --upgrade pip
          pip install -r requirements.txt
      
      - name: Run linter
        working-directory: ./code-execution-api
        run: flake8 app
      
      - name: Run type check
        working-directory: ./code-execution-api
        run: mypy app
      
      - name: Run tests
        working-directory: ./code-execution-api
        run: pytest --cov=app
```

## Monitoring & Logging

### Structured Logging
```typescript
// user-api/src/utils/logger.util.ts
import winston from 'winston';

const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'white',
};

winston.addColors(colors);

const format = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

const transports = [
  new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize({ all: true }),
      winston.format.printf(
        (info) => `${info.timestamp} ${info.level}: ${info.message}`
      )
    ),
  }),
  new winston.transports.File({
    filename: 'logs/error.log',
    level: 'error',
  }),
  new winston.transports.File({ filename: 'logs/combined.log' }),
];

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  levels,
  format,
  transports,
});

// Usage
logger.info('User logged in', { userId: '123', ip: req.ip });
logger.error('Database connection failed', { error: error.message });
```

## Documentation Standards

### API Documentation Example
```typescript
/**
 * Create a new assignment
 * 
 * @route POST /api/assignments
 * @access Private (Teacher only)
 * @param {CreateAssignmentDTO} body - Assignment data
 * @returns {Assignment} Created assignment
 * @throws {ValidationError} 400 - Invalid input data
 * @throws {UnauthorizedError} 401 - Not authenticated
 * @throws {ForbiddenError} 403 - Not a teacher
 * 
 * @example
 * POST /api/assignments
 * Authorization: Bearer <token>
 * Content-Type: application/json
 * 
 * {
 *   "title": "Array Manipulation",
 *   "description": "Implement array sorting algorithms",
 *   "difficulty": "MEDIUM",
 *   "language": "python",
 *   "starterCode": "def sort_array(arr):\n    pass",
 *   "testCases": [
 *     {
 *       "input": "[3, 1, 2]",
 *       "expectedOutput": "[1, 2, 3]",
 *       "isHidden": false,
 *       "points": 10
 *     }
 *   ]
 * }
 */
async create(req: Request, res: Response) {
  // Implementation
}
```

## Key Reminders

### Security First
- **Never** commit secrets or API keys
- **Always** validate and sanitize user input
- **Always** use parameterized queries
- **Never** trust client-side validation alone
- **Always** implement rate limiting
- **Always** use HTTPS in production
- **Never** expose internal error details to clients

### Code Quality
- **Write tests first** (TDD when possible)
- **Keep functions small** (single responsibility)
- **Use TypeScript strictly** (no `any`)
- **Document complex logic** (JSDoc/docstrings)
- **Follow naming conventions** consistently
- **Review your own code** before submitting PR

### Performance
- **Index database** queries appropriately
- **Use caching** for frequently accessed data
- **Implement pagination** for large datasets
- **Optimize images** and static assets
- **Lazy load** heavy components
- **Monitor** query performance

### User Experience
- **Handle errors gracefully** with user-friendly messages
- **Show loading states** during async operations
- **Provide feedback** for user actions
- **Make it responsive** for all devices
- **Ensure accessibility** (ARIA labels, keyboard navigation)
- **Test on real devices** before releasing

---

**Last Updated**: January 2026  
**Maintainer**: LearniQ Development Team  
**Version**: 1.0.0

For questions or suggestions, please create an issue in the repository.