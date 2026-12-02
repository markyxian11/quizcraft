import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { MongoClient, type Collection, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type {
  QuestionResult,
  QuizAttempt,
  QuizQuestion,
  QuizSubject,
  User,
  UserRole,
} from '../src/types.ts';

export interface StoredUser extends User {
  passwordHash: string;
  passwordSalt: string;
}

export interface StoredQuestion extends QuizQuestion {
  correctIndex: number;
}

export interface StoredQuiz {
  id: string;
  title: string;
  description: string;
  subject: QuizSubject;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  timeLimitMinutes: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
  questions: StoredQuestion[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const MONGO_DATA_DIR = path.join(DATA_DIR, 'mongodb');
const LEGACY_SQLITE_PATH = path.join(DATA_DIR, 'quizcraft.db');

export function hashPassword(
  password: string,
  existingSalt?: string
): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const { hash: candidate } = hashPassword(password, salt);
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function scoreQuizAnswers(
  quiz: StoredQuiz,
  answers: (number | null)[]
): {
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  results: QuestionResult[];
} {
  let score = 0;
  let maxScore = 0;
  let correctCount = 0;

  const results: QuestionResult[] = quiz.questions.map((question, idx) => {
    const rawSelected = idx < answers.length ? answers[idx] : null;
    const selectedIndex =
      typeof rawSelected === 'number' &&
      Number.isInteger(rawSelected) &&
      rawSelected >= 0 &&
      rawSelected < question.options.length
        ? rawSelected
        : null;
    const isCorrect = selectedIndex !== null && selectedIndex === question.correctIndex;
    const earnedPoints = isCorrect ? question.points : 0;
    score += earnedPoints;
    maxScore += question.points;
    if (isCorrect) correctCount += 1;

    return {
      questionId: question.id,
      prompt: question.prompt,
      options: question.options,
      selectedIndex,
      correctIndex: question.correctIndex,
      isCorrect,
      earnedPoints,
      maxPoints: question.points,
      explanation: question.explanation,
    };
  });

  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  return { score, maxScore, percentage, correctCount, results };
}

function buildSeedData(): {
  users: StoredUser[];
  quizzes: StoredQuiz[];
  attempts: QuizAttempt[];
} {
  const teacherPass = hashPassword('teacher123');
  const studentPass = hashPassword('student123');
  const extraPass = hashPassword('demo1234');

  const users: StoredUser[] = [
    {
      id: 'usr_teacher_elena',
      name: 'Prof. Elena Rostova',
      email: 'elena.rostova@quizcraft.edu',
      role: 'teacher',
      createdAt: '2026-10-12T08:30:00.000Z',
      passwordHash: teacherPass.hash,
      passwordSalt: teacherPass.salt,
    },
    {
      id: 'usr_student_maya',
      name: 'Maya Lin',
      email: 'maya.lin@quizcraft.edu',
      role: 'student',
      createdAt: '2026-10-14T10:15:00.000Z',
      passwordHash: studentPass.hash,
      passwordSalt: studentPass.salt,
    },
    {
      id: 'usr_student_liam',
      name: 'Liam O’Connor',
      email: 'liam.oconnor@quizcraft.edu',
      role: 'student',
      createdAt: '2026-10-15T11:00:00.000Z',
      passwordHash: extraPass.hash,
      passwordSalt: extraPass.salt,
    },
    {
      id: 'usr_student_sofia',
      name: 'Sofia Alvarez',
      email: 'sofia.alvarez@quizcraft.edu',
      role: 'student',
      createdAt: '2026-10-16T09:45:00.000Z',
      passwordHash: extraPass.hash,
      passwordSalt: extraPass.salt,
    },
    {
      id: 'usr_teacher_marcus',
      name: 'Dr. Marcus Vance',
      email: 'marcus.vance@quizcraft.edu',
      role: 'teacher',
      createdAt: '2026-10-18T14:20:00.000Z',
      passwordHash: extraPass.hash,
      passwordSalt: extraPass.salt,
    },
  ];

  const quizzes: StoredQuiz[] = [
    {
      id: 'quiz_it_networking',
      title: 'TCP/IP, OSI Model & Subnetting Essentials',
      description:
        'Core Information Technology networking fundamentals covering OSI layers, DNS, DHCP, and CIDR subnet masks.',
      subject: 'Networking',
      authorId: 'usr_teacher_elena',
      authorName: 'Prof. Elena Rostova',
      authorRole: 'teacher',
      timeLimitMinutes: 10,
      published: true,
      createdAt: '2026-11-01T09:00:00.000Z',
      updatedAt: '2026-11-01T09:00:00.000Z',
      questions: [
        {
          id: 'q_net_1',
          prompt:
            'Which layer of the OSI model is responsible for logical IP addressing and packet routing across different networks?',
          options: [
            'Layer 2 — Data Link',
            'Layer 3 — Network',
            'Layer 4 — Transport',
            'Layer 5 — Session',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'Layer 3 (Network Layer) handles logical IP addressing and determines optimal routing paths between networks.',
        },
        {
          id: 'q_net_2',
          prompt:
            'How many usable host IPv4 addresses are available in a /26 subnet (255.255.255.192)?',
          options: ['30 usable hosts', '62 usable hosts', '64 usable hosts', '126 usable hosts'],
          correctIndex: 1,
          points: 20,
          explanation:
            'A /26 subnet leaves 6 host bits (2⁶ = 64 addresses), minus 2 reserved addresses (network and broadcast) = 62 usable hosts.',
        },
        {
          id: 'q_net_3',
          prompt:
            'Which protocol translates human-readable domain names into IP addresses?',
          options: ['DHCP', 'ARP', 'DNS', 'ICMP'],
          correctIndex: 2,
          points: 20,
          explanation:
            'The Domain Name System (DNS) resolves domain names such as example.com into IPv4 or IPv6 addresses.',
        },
        {
          id: 'q_net_4',
          prompt: 'What is the key reliability advantage of TCP compared to UDP?',
          options: [
            'Lower header overhead with connectionless datagrams',
            'Ordered delivery, acknowledgments, and retransmission of lost packets',
            'Automatic hardware MAC address assignment',
            'Built-in symmetric AES encryption on all ports',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'TCP establishes a connection via a three-way handshake and guarantees ordered, acknowledged delivery.',
        },
        {
          id: 'q_net_5',
          prompt: 'Which default TCP port is used by HTTPS traffic?',
          options: ['22', '53', '80', '443'],
          correctIndex: 3,
          points: 20,
          explanation:
            'HTTPS uses TLS over TCP port 443 by default (while plain HTTP uses port 80).',
        },
      ],
    },
    {
      id: 'quiz_it_cybersecurity',
      title: 'Authentication, Encryption & OWASP Defense',
      description:
        'Test practical IT security concepts: salted password hashing, TLS certificates, SQL injection prevention, and least privilege.',
      subject: 'Cybersecurity',
      authorId: 'usr_teacher_marcus',
      authorName: 'Dr. Marcus Vance',
      authorRole: 'teacher',
      timeLimitMinutes: 10,
      published: true,
      createdAt: '2026-11-02T10:30:00.000Z',
      updatedAt: '2026-11-02T10:30:00.000Z',
      questions: [
        {
          id: 'q_sec_1',
          prompt:
            'Why should password storage combine a unique random salt with a slow key derivation function such as scrypt or Argon2?',
          options: [
            'To allow passwords to be decrypted back into plaintext for support staff',
            'To defeat rainbow table attacks and slow down brute-force cracking',
            'To compress password strings to fit inside HTTP headers',
            'To eliminate the need for HTTPS transport encryption',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'Unique salts prevent precomputed rainbow table lookups, while memory-hard functions make brute-force guessing computationally expensive.',
        },
        {
          id: 'q_sec_2',
          prompt:
            'Which coding practice is the primary defense against SQL Injection vulnerabilities?',
          options: [
            'Base64-encoding user inputs before string concatenation',
            'Using parameterized queries (prepared statements)',
            'Hiding database table names in client JavaScript',
            'Running the web server on a non-standard port',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'Parameterized queries separate SQL code structure from user-supplied data so inputs cannot alter query logic.',
        },
        {
          id: 'q_sec_3',
          prompt: 'In the CIA Triad of Information Security, what does "Integrity" guarantee?',
          options: [
            'Systems stay online 99.99% of the year',
            'Data has not been altered or tampered with in an unauthorized manner',
            'Only administrators can read network logs',
            'User passwords expire every 30 days',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'Integrity ensures information remains accurate, complete, and protected from unauthorized modification.',
        },
        {
          id: 'q_sec_4',
          prompt: 'What does the Principle of Least Privilege require when configuring IT roles?',
          options: [
            'Every employee starts with administrator rights until audited',
            'Users and services receive only the minimum permissions needed to perform their task',
            'Service accounts share one root password across environments',
            'All database tables remain read-only for all users',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'Least privilege limits blast radius if an account or service is compromised.',
        },
        {
          id: 'q_sec_5',
          prompt:
            'Which HTTP cookie flag prevents client-side JavaScript (such as XSS payloads) from reading a session cookie via document.cookie?',
          options: ['Max-Age', 'Path=/', 'HttpOnly', 'Domain'],
          correctIndex: 2,
          points: 20,
          explanation:
            'Setting HttpOnly restricts cookie access strictly to HTTP requests and blocks document.cookie access.',
        },
      ],
    },
    {
      id: 'quiz_it_databases',
      title: 'Relational Modeling, SQL Joins & ACID Transactions',
      description:
        'Assess core database administration and design skills: primary/foreign keys, normalization, indexes, and transaction isolation.',
      subject: 'Database Systems',
      authorId: 'usr_teacher_elena',
      authorName: 'Prof. Elena Rostova',
      authorRole: 'teacher',
      timeLimitMinutes: 10,
      published: true,
      createdAt: '2026-11-03T13:15:00.000Z',
      updatedAt: '2026-11-03T13:15:00.000Z',
      questions: [
        {
          id: 'q_db_1',
          prompt:
            'In a relational SQL database, what is the purpose of a Foreign Key constraint?',
          options: [
            'It encrypts rows stored in a secondary table',
            'It enforces referential integrity by linking a column to a primary or unique key in another table',
            'It automatically sorts query results alphabetically',
            'It replaces the need for a primary key',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'A foreign key ensures that values in the child table correspond to valid existing records in the referenced parent table.',
        },
        {
          id: 'q_db_2',
          prompt:
            'Which SQL JOIN returns all rows from the left table and matching rows from the right table (or NULL when no match exists)?',
          options: ['INNER JOIN', 'LEFT OUTER JOIN', 'CROSS JOIN', 'NATURAL UNION'],
          correctIndex: 1,
          points: 20,
          explanation:
            'LEFT OUTER JOIN (or LEFT JOIN) preserves every row from the left table regardless of whether a match exists on the right.',
        },
        {
          id: 'q_db_3',
          prompt: 'In ACID transactions, what does "Atomicity" ensure?',
          options: [
            'All operations in a transaction succeed together or roll back completely as a single unit',
            'Queries run across multiple CPU cores simultaneously',
            'Database backups run once every hour',
            'Indexes never consume extra disk space',
          ],
          correctIndex: 0,
          points: 20,
          explanation:
            'Atomicity guarantees an all-or-nothing transaction outcome so partial writes never leave inconsistent state.',
        },
        {
          id: 'q_db_4',
          prompt: 'When is adding a B-Tree index to a database column most beneficial?',
          options: [
            'When the column is frequently used in WHERE filters, JOIN predicates, or ORDER BY clauses',
            'When the table only has 5 rows total',
            'When you want to speed up bulk INSERT operations with zero overhead',
            'When storing large binary video blobs',
          ],
          correctIndex: 0,
          points: 20,
          explanation:
            'Indexes accelerate selective lookups and joins at the cost of small additional storage and write maintenance.',
        },
        {
          id: 'q_db_5',
          prompt:
            'Which SQL clause filters grouped aggregate results (such as COUNT(*) > 5) after GROUP BY has been evaluated?',
          options: ['WHERE', 'HAVING', 'DISTINCT', 'LIMIT'],
          correctIndex: 1,
          points: 20,
          explanation:
            'WHERE filters rows before grouping, whereas HAVING filters groups created by GROUP BY.',
        },
      ],
    },
    {
      id: 'quiz_astro_physics',
      title: 'Orbital Mechanics & Wave Physics',
      description:
        'Explore Kepler’s laws, gravitational escape velocity, and wave interference fundamentals.',
      subject: 'Science',
      authorId: 'usr_teacher_elena',
      authorName: 'Prof. Elena Rostova',
      authorRole: 'teacher',
      timeLimitMinutes: 10,
      published: true,
      createdAt: '2026-10-20T09:00:00.000Z',
      updatedAt: '2026-10-20T09:00:00.000Z',
      questions: [
        {
          id: 'q_ap_1',
          prompt:
            'According to Kepler’s Second Law, a line joining a planet and the Sun sweeps out equal areas during equal intervals of time because:',
          options: [
            'Orbital velocity remains constant at all points',
            'Angular momentum of the planet is conserved',
            'Solar radiation pressure balances gravity',
            'Planetary mass fluctuates along the ellipse',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'Gravitational force acts radially toward the Sun, producing zero torque and conserving angular momentum—making planets move faster near perihelion.',
        },
        {
          id: 'q_ap_2',
          prompt:
            'If the distance between two point masses is tripled, how does the gravitational attraction between them change?',
          options: [
            'Decreases to 1/3 of the original force',
            'Decreases to 1/6 of the original force',
            'Decreases to 1/9 of the original force',
            'Increases by a factor of 3',
          ],
          correctIndex: 2,
          points: 20,
          explanation:
            'Newton’s law of universal gravitation follows an inverse-square relationship (F ∝ 1/r²), so tripling r reduces force by 3² = 9.',
        },
        {
          id: 'q_ap_3',
          prompt:
            'Two coherent light waves arrive at a detector exactly half a wavelength out of phase. What occurs?',
          options: [
            'Constructive interference with doubled amplitude',
            'Destructive interference producing a dark fringe',
            'Frequency doubling without amplitude change',
            'Complete polarization rotation',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'A phase difference of λ/2 (180 degrees) aligns crests with troughs, resulting in destructive interference.',
        },
        {
          id: 'q_ap_4',
          prompt:
            'Which property of an electromagnetic wave determines the energy of an individual photon?',
          options: ['Amplitude', 'Frequency', 'Phase angle', 'Propagation medium'],
          correctIndex: 1,
          points: 20,
          explanation:
            'Photon energy is given by Planck’s relation E = hf, directly proportional to wave frequency.',
        },
        {
          id: 'q_ap_5',
          prompt:
            'Approximately what speed must a spacecraft reach near Earth’s surface to achieve escape velocity (ignoring atmospheric drag)?',
          options: ['7.9 km/s', '11.2 km/s', '16.5 km/s', '29.8 km/s'],
          correctIndex: 1,
          points: 20,
          explanation:
            'Low-Earth orbital velocity is ~7.9 km/s, whereas escape velocity √(2GM/R) is ~11.2 km/s.',
        },
      ],
    },
    {
      id: 'quiz_calculus_geom',
      title: 'Trigonometric Curves & Polyhedral Geometry',
      description:
        'Test mastery of periodic functions, derivatives of sine waves, and Euler’s polyhedral formula.',
      subject: 'Mathematics',
      authorId: 'usr_teacher_marcus',
      authorName: 'Dr. Marcus Vance',
      authorRole: 'teacher',
      timeLimitMinutes: 12,
      published: true,
      createdAt: '2026-10-22T11:30:00.000Z',
      updatedAt: '2026-10-22T11:30:00.000Z',
      questions: [
        {
          id: 'q_cg_1',
          prompt: 'What is the fundamental period of the function f(x) = 3 sin(4x − π)?',
          options: ['π / 2', 'π', '2π', '4π'],
          correctIndex: 0,
          points: 25,
          explanation:
            'For sin(bx + c), the period is 2π / |b|. Here b = 4, so 2π / 4 = π / 2.',
        },
        {
          id: 'q_cg_2',
          prompt:
            'For any convex polyhedron with V vertices, E edges, and F faces, Euler’s formula states that V − E + F equals:',
          options: ['0', '1', '2', '4'],
          correctIndex: 2,
          points: 25,
          explanation:
            'Euler’s characteristic for all convex polyhedra (and planar connected graphs) is always 2.',
        },
        {
          id: 'q_cg_3',
          prompt: 'How many faces does a regular icosahedron have?',
          options: ['8 triangular faces', '12 pentagonal faces', '20 triangular faces', '24 square faces'],
          correctIndex: 2,
          points: 25,
          explanation:
            'An icosahedron is the Platonic solid composed of 20 equilateral triangles.',
        },
        {
          id: 'q_cg_4',
          prompt: 'At x = π/3, what is the instantaneous slope of y = sin(x)?',
          options: ['1 / 2', '√3 / 2', '−1 / 2', '1'],
          correctIndex: 0,
          points: 25,
          explanation:
            'The derivative of sin(x) is cos(x), and cos(π/3) = 1/2.',
        },
      ],
    },
    {
      id: 'quiz_algorithms_cs',
      title: 'Graph Algorithms & Complexity Analysis',
      description:
        'Evaluate shortest-path algorithms, Big-O bounds, and data structure trade-offs.',
      subject: 'Computer Science',
      authorId: 'usr_teacher_elena',
      authorName: 'Prof. Elena Rostova',
      authorRole: 'teacher',
      timeLimitMinutes: 8,
      published: true,
      createdAt: '2026-10-25T15:10:00.000Z',
      updatedAt: '2026-10-25T15:10:00.000Z',
      questions: [
        {
          id: 'q_cs_1',
          prompt:
            'Which graph traversal algorithm guarantees the shortest path (fewest edges) in an unweighted graph?',
          options: [
            'Depth-First Search (DFS)',
            'Breadth-First Search (BFS)',
            'Topological Sort',
            'Prim’s Minimum Spanning Tree',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'BFS explores vertices layer by layer in increasing order of edge distance from the source.',
        },
        {
          id: 'q_cs_2',
          prompt:
            'What is the worst-case time complexity of looking up a key in a balanced Binary Search Tree with N nodes?',
          options: ['O(1)', 'O(log N)', 'O(N)', 'O(N log N)'],
          correctIndex: 1,
          points: 20,
          explanation:
            'A balanced BST maintains height O(log N), bounding search comparisons to logarithmic depth.',
        },
        {
          id: 'q_cs_3',
          prompt: 'Why can Dijkstra’s algorithm fail when a graph contains negative edge weights?',
          options: [
            'It requires the graph to be directed and acyclic',
            'A finalized vertex could later receive a shorter path via a negative edge',
            'Priority queues cannot store negative integers',
            'It visits every vertex more than once automatically',
          ],
          correctIndex: 1,
          points: 20,
          explanation:
            'Dijkstra assumes path lengths never decrease as edges are added; negative weights break that greedy invariant.',
        },
        {
          id: 'q_cs_4',
          prompt: 'Which data structure provides amortized O(1) push and pop from both ends?',
          options: ['Singly linked list', 'Double-ended queue (Deque)', 'Binary min-heap', 'Adjacency matrix'],
          correctIndex: 1,
          points: 20,
          explanation:
            'A deque (implemented as a circular buffer or doubly linked list) supports O(1) operations at both head and tail.',
        },
        {
          id: 'q_cs_5',
          prompt: 'In Big-O notation, which recurrence relation describes standard Merge Sort?',
          options: ['T(n) = T(n−1) + O(1)', 'T(n) = 2T(n/2) + O(n)', 'T(n) = T(n/2) + O(1)', 'T(n) = 4T(n/2) + O(n²)'],
          correctIndex: 1,
          points: 20,
          explanation:
            'Merge Sort divides an array into two halves and merges them in linear time, yielding O(n log n) via the Master Theorem.',
        },
      ],
    },
    {
      id: 'quiz_modern_history',
      title: 'Scientific Revolution & Printing Era',
      description:
        'Created by Maya Lin for seminar review: trace key milestones from Gutenberg to early astronomy.',
      subject: 'History',
      authorId: 'usr_student_maya',
      authorName: 'Maya Lin',
      authorRole: 'student',
      timeLimitMinutes: 8,
      published: true,
      createdAt: '2026-10-28T17:40:00.000Z',
      updatedAt: '2026-10-28T17:40:00.000Z',
      questions: [
        {
          id: 'q_mh_1',
          prompt:
            'Around 1440, which invention dramatically lowered the cost of reproducing scholarly treatises in Europe?',
          options: [
            'The rotary steam press',
            'Movable metal type printing press',
            'Woodblock lithography',
            'The telegraph relay',
          ],
          correctIndex: 1,
          points: 25,
          explanation:
            'Johannes Gutenberg’s movable metal type press enabled rapid, durable, and scalable book production.',
        },
        {
          id: 'q_mh_2',
          prompt:
            'Which 1543 publication by Nicolaus Copernicus proposed a heliocentric model of the solar system?',
          options: [
            'Principia Mathematica',
            'De revolutionibus orbium coelestium',
            'Novum Organum',
            'Sidereus Nuncius',
          ],
          correctIndex: 1,
          points: 25,
          explanation:
            'On the Revolutions of the Heavenly Spheres (1543) placed the Sun rather than Earth at the center.',
        },
        {
          id: 'q_mh_3',
          prompt: 'What empirical method did Francis Bacon champion in Novum Organum (1620)?',
          options: [
            'Pure deductive syllogism without observation',
            'Inductive reasoning grounded in systematic experimentation',
            'Astrological correlation tables',
            'Rhetorical dialectics alone',
          ],
          correctIndex: 1,
          points: 25,
          explanation:
            'Baconian induction emphasized gathering experimental evidence before formulating general axioms.',
        },
        {
          id: 'q_mh_4',
          prompt:
            'In 1610, which astronomical observation by Galileo provided direct evidence against all bodies orbiting Earth?',
          options: [
            'Discovery of Neptune’s rings',
            'Four moons orbiting Jupiter',
            'Measurement of cosmic background radiation',
            'Mapping the Oort Cloud',
          ],
          correctIndex: 1,
          points: 25,
          explanation:
            'Observing the Galilean moons orbiting Jupiter proved that not every celestial body revolves around Earth.',
        },
      ],
    },
  ];

  const seedAttemptsSpec: Array<{
    id: string;
    quizId: string;
    userId: string;
    answers: number[];
    timeTakenSeconds: number;
    completedAt: string;
  }> = [
    {
      id: 'att_1',
      quizId: 'quiz_astro_physics',
      userId: 'usr_student_maya',
      answers: [1, 2, 1, 1, 1],
      timeTakenSeconds: 184,
      completedAt: '2026-11-02T14:20:00.000Z',
    },
    {
      id: 'att_2',
      quizId: 'quiz_calculus_geom',
      userId: 'usr_student_maya',
      answers: [0, 2, 2, 1],
      timeTakenSeconds: 215,
      completedAt: '2026-11-04T16:10:00.000Z',
    },
    {
      id: 'att_3',
      quizId: 'quiz_algorithms_cs',
      userId: 'usr_student_maya',
      answers: [1, 1, 1, 1, 0],
      timeTakenSeconds: 162,
      completedAt: '2026-11-07T11:30:00.000Z',
    },
    {
      id: 'att_4',
      quizId: 'quiz_astro_physics',
      userId: 'usr_student_liam',
      answers: [1, 2, 0, 1, 1],
      timeTakenSeconds: 210,
      completedAt: '2026-11-03T09:45:00.000Z',
    },
    {
      id: 'att_5',
      quizId: 'quiz_algorithms_cs',
      userId: 'usr_student_liam',
      answers: [1, 1, 1, 1, 1],
      timeTakenSeconds: 148,
      completedAt: '2026-11-06T13:15:00.000Z',
    },
    {
      id: 'att_6',
      quizId: 'quiz_calculus_geom',
      userId: 'usr_student_liam',
      answers: [0, 2, 1, 0],
      timeTakenSeconds: 245,
      completedAt: '2026-11-08T10:05:00.000Z',
    },
    {
      id: 'att_7',
      quizId: 'quiz_astro_physics',
      userId: 'usr_student_sofia',
      answers: [1, 0, 1, 1, 0],
      timeTakenSeconds: 260,
      completedAt: '2026-11-05T15:50:00.000Z',
    },
    {
      id: 'att_8',
      quizId: 'quiz_modern_history',
      userId: 'usr_student_sofia',
      answers: [1, 1, 1, 1],
      timeTakenSeconds: 132,
      completedAt: '2026-11-09T18:20:00.000Z',
    },
    {
      id: 'att_9',
      quizId: 'quiz_modern_history',
      userId: 'usr_student_liam',
      answers: [1, 1, 1, 0],
      timeTakenSeconds: 158,
      completedAt: '2026-11-10T12:10:00.000Z',
    },
    {
      id: 'att_10',
      quizId: 'quiz_algorithms_cs',
      userId: 'usr_student_sofia',
      answers: [1, 1, 0, 1, 1],
      timeTakenSeconds: 195,
      completedAt: '2026-11-11T08:40:00.000Z',
    },
    {
      id: 'att_11',
      quizId: 'quiz_it_networking',
      userId: 'usr_student_maya',
      answers: [1, 1, 2, 1, 3],
      timeTakenSeconds: 144,
      completedAt: '2026-11-12T10:15:00.000Z',
    },
    {
      id: 'att_12',
      quizId: 'quiz_it_cybersecurity',
      userId: 'usr_student_liam',
      answers: [1, 1, 1, 1, 0],
      timeTakenSeconds: 168,
      completedAt: '2026-11-13T14:35:00.000Z',
    },
    {
      id: 'att_13',
      quizId: 'quiz_it_databases',
      userId: 'usr_student_sofia',
      answers: [1, 1, 0, 0, 1],
      timeTakenSeconds: 151,
      completedAt: '2026-11-14T09:20:00.000Z',
    },
  ];

  const attempts: QuizAttempt[] = seedAttemptsSpec.map((spec) => {
    const quiz = quizzes.find((q) => q.id === spec.quizId)!;
    const user = users.find((u) => u.id === spec.userId)!;
    const evaluated = scoreQuizAnswers(quiz, spec.answers);
    return {
      id: spec.id,
      quizId: quiz.id,
      quizTitle: quiz.title,
      subject: quiz.subject,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      score: evaluated.score,
      maxScore: evaluated.maxScore,
      percentage: evaluated.percentage,
      correctCount: evaluated.correctCount,
      totalQuestions: quiz.questions.length,
      timeTakenSeconds: spec.timeTakenSeconds,
      completedAt: spec.completedAt,
      answers: spec.answers,
      results: evaluated.results,
    };
  });

  return { users, quizzes, attempts };
}

function isLocalMongoUri(uri: string): boolean {
  try {
    const normalized = uri.replace(/^mongodb(\+srv)?:\/\//i, 'http://');
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return /^mongodb:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(uri);
  }
}

export class QuizCraftStore {
  private client: MongoClient | null = null;
  private memoryServer: MongoMemoryServer | null = null;
  private db: Db | null = null;
  private usersCol!: Collection<StoredUser>;
  private quizzesCol!: Collection<StoredQuiz>;
  private attemptsCol!: Collection<QuizAttempt>;
  public modeLabel = 'MongoDB';

  async connect(): Promise<void> {
    const configuredUri = (process.env.MONGODB_URI ?? '').trim();
    const dbName = (process.env.MONGODB_DB_NAME ?? 'quizcraft').trim() || 'quizcraft';

    if (configuredUri) {
      const localUri = isLocalMongoUri(configuredUri);
      const candidateClient = new MongoClient(configuredUri, {
        serverSelectionTimeoutMS: localUri ? 2500 : 10000,
      });
      try {
        await candidateClient.connect();
        await candidateClient.db(dbName).command({ ping: 1 });
        this.client = candidateClient;
        this.modeLabel = 'Configured MongoDB URI';
      } catch (err) {
        await candidateClient.close().catch(() => {});
        if (!localUri) {
          throw err;
        }
        console.warn(
          'No MongoDB service reachable at localhost MONGODB_URI; starting embedded local MongoDB in ./data/mongodb.'
        );
      }
    }

    if (!this.client) {
      fs.mkdirSync(MONGO_DATA_DIR, { recursive: true });
      this.memoryServer = await MongoMemoryServer.create({
        instance: {
          dbPath: MONGO_DATA_DIR,
          storageEngine: 'wiredTiger',
        },
      });
      const embeddedUri = this.memoryServer.getUri();
      this.client = new MongoClient(embeddedUri);
      await this.client.connect();
      this.modeLabel = 'Local MongoDB (WiredTiger persistent store)';
    }

    this.db = this.client.db(dbName);

    this.usersCol = this.db.collection<StoredUser>('users');
    this.quizzesCol = this.db.collection<StoredQuiz>('quizzes');
    this.attemptsCol = this.db.collection<QuizAttempt>('attempts');

    await Promise.all([
      this.usersCol.createIndex({ id: 1 }, { unique: true }),
      this.usersCol.createIndex({ email: 1 }, { unique: true }),
      this.quizzesCol.createIndex({ id: 1 }, { unique: true }),
      this.quizzesCol.createIndex({ subject: 1 }),
      this.quizzesCol.createIndex({ authorId: 1 }),
      this.attemptsCol.createIndex({ id: 1 }, { unique: true }),
      this.attemptsCol.createIndex({ quizId: 1 }),
      this.attemptsCol.createIndex({ userId: 1 }),
    ]);

    await this.migrateFromLegacySqliteIfEmpty();
    await this.ensureSeedData();
  }

  private async migrateFromLegacySqliteIfEmpty(): Promise<void> {
    const existingUsers = await this.usersCol.countDocuments();
    if (existingUsers > 0 || !fs.existsSync(LEGACY_SQLITE_PATH)) return;

    try {
      const { DatabaseSync } = await import('node:sqlite');
      const sqlite = new DatabaseSync(LEGACY_SQLITE_PATH, { readOnly: true });

      const userRows = sqlite.prepare('SELECT * FROM users').all() as Record<string, unknown>[];
      const quizRows = sqlite.prepare('SELECT * FROM quizzes').all() as Record<string, unknown>[];
      const questionRows = sqlite
        .prepare('SELECT * FROM questions ORDER BY sort_order ASC')
        .all() as Record<string, unknown>[];
      const attemptRows = sqlite
        .prepare('SELECT * FROM attempts')
        .all() as Record<string, unknown>[];

      sqlite.close();

      for (const row of userRows) {
        await this.usersCol.updateOne(
          { id: String(row.id) },
          {
            $setOnInsert: {
              id: String(row.id),
              name: String(row.name),
              email: String(row.email).toLowerCase(),
              role: row.role === 'teacher' ? 'teacher' : 'student',
              createdAt: String(row.created_at),
              passwordHash: String(row.password_hash),
              passwordSalt: String(row.password_salt),
            },
          },
          { upsert: true }
        );
      }

      const questionsByQuiz = new Map<string, StoredQuestion[]>();
      for (const qRow of questionRows) {
        const qId = String(qRow.quiz_id);
        const list = questionsByQuiz.get(qId) ?? [];
        list.push({
          id: String(qRow.id),
          prompt: String(qRow.prompt),
          options: JSON.parse(String(qRow.options_json)) as string[],
          correctIndex: Number(qRow.correct_index),
          points: Number(qRow.points),
          explanation: String(qRow.explanation ?? ''),
        });
        questionsByQuiz.set(qId, list);
      }

      for (const row of quizRows) {
        const id = String(row.id);
        await this.quizzesCol.updateOne(
          { id },
          {
            $setOnInsert: {
              id,
              title: String(row.title),
              description: String(row.description),
              subject: String(row.subject) as QuizSubject,
              authorId: String(row.author_id),
              authorName: String(row.author_name),
              authorRole: row.author_role === 'teacher' ? 'teacher' : 'student',
              timeLimitMinutes: Number(row.time_limit_minutes),
              published: Boolean(row.published),
              createdAt: String(row.created_at),
              updatedAt: String(row.updated_at),
              questions: questionsByQuiz.get(id) ?? [],
            },
          },
          { upsert: true }
        );
      }

      for (const row of attemptRows) {
        await this.attemptsCol.updateOne(
          { id: String(row.id) },
          {
            $setOnInsert: {
              id: String(row.id),
              quizId: String(row.quiz_id),
              quizTitle: String(row.quiz_title),
              subject: String(row.subject) as QuizSubject,
              userId: String(row.user_id),
              userName: String(row.user_name),
              userRole: row.user_role === 'teacher' ? 'teacher' : 'student',
              score: Number(row.score),
              maxScore: Number(row.max_score),
              percentage: Number(row.percentage),
              correctCount: Number(row.correct_count),
              totalQuestions: Number(row.total_questions),
              timeTakenSeconds: Number(row.time_taken_seconds),
              completedAt: String(row.completed_at),
              answers: JSON.parse(String(row.answers_json)) as (number | null)[],
              results: JSON.parse(String(row.results_json)) as QuestionResult[],
            },
          },
          { upsert: true }
        );
      }
    } catch {
      // Skip legacy SQLite migration if unavailable or unreadable
    }
  }

  private async ensureSeedData(): Promise<void> {
    const seed = buildSeedData();

    for (const user of seed.users) {
      await this.usersCol.updateOne(
        { id: user.id },
        { $setOnInsert: user },
        { upsert: true }
      );
    }

    for (const quiz of seed.quizzes) {
      await this.quizzesCol.updateOne(
        { id: quiz.id },
        { $setOnInsert: quiz },
        { upsert: true }
      );
    }

    for (const attempt of seed.attempts) {
      await this.attemptsCol.updateOne(
        { id: attempt.id },
        { $setOnInsert: attempt },
        { upsert: true }
      );
    }
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
    }
    if (this.memoryServer) {
      await this.memoryServer.stop();
      this.memoryServer = null;
    }
  }

  async getUsers(): Promise<StoredUser[]> {
    return this.usersCol
      .find({}, { projection: { _id: 0 } })
      .sort({ createdAt: 1 })
      .toArray();
  }

  async getUserCounts(): Promise<{
    totalUsers: number;
    teachers: number;
    students: number;
  }> {
    const [totalUsers, teachers, students] = await Promise.all([
      this.usersCol.countDocuments(),
      this.usersCol.countDocuments({ role: 'teacher' }),
      this.usersCol.countDocuments({ role: 'student' }),
    ]);
    return { totalUsers, teachers, students };
  }

  async findUserByEmail(email: string): Promise<StoredUser | undefined> {
    if (typeof email !== 'string') return undefined;
    const normalized = email.trim().toLowerCase();
    if (!normalized) return undefined;
    const doc = await this.usersCol.findOne(
      { email: normalized },
      { projection: { _id: 0 } }
    );
    return doc ?? undefined;
  }

  async findUserById(id: string): Promise<StoredUser | undefined> {
    if (typeof id !== 'string' || !id) return undefined;
    const doc = await this.usersCol.findOne({ id }, { projection: { _id: 0 } });
    return doc ?? undefined;
  }

  async createUser(input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): Promise<StoredUser> {
    const { hash, salt } = hashPassword(input.password);
    const user: StoredUser = {
      id: `usr_${crypto.randomUUID().slice(0, 8)}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      role: input.role,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };
    await this.usersCol.insertOne({ ...user });
    return user;
  }

  async updateUserProfile(
    userId: string,
    updates: {
      name?: string;
      email?: string;
      passwordHash?: string;
      passwordSalt?: string;
    }
  ): Promise<StoredUser | undefined> {
    if (typeof userId !== 'string' || !userId) return undefined;
    const setFields: Partial<StoredUser> = {};
    if (typeof updates.name === 'string') {
      setFields.name = updates.name.trim();
    }
    if (typeof updates.email === 'string') {
      setFields.email = updates.email.trim().toLowerCase();
    }
    if (
      typeof updates.passwordHash === 'string' &&
      typeof updates.passwordSalt === 'string'
    ) {
      setFields.passwordHash = updates.passwordHash;
      setFields.passwordSalt = updates.passwordSalt;
    }
    if (Object.keys(setFields).length === 0) {
      return this.findUserById(userId);
    }

    const updated = await this.usersCol.findOneAndUpdate(
      { id: userId },
      { $set: setFields },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
    if (!updated) return undefined;

    if (typeof setFields.name === 'string') {
      await Promise.all([
        this.quizzesCol.updateMany(
          { authorId: userId },
          { $set: { authorName: setFields.name } }
        ),
        this.attemptsCol.updateMany(
          { userId },
          { $set: { userName: setFields.name } }
        ),
      ]);
    }

    return updated;
  }

  async deleteUserAccount(userId: string): Promise<boolean> {
    if (typeof userId !== 'string' || !userId) return false;
    const result = await this.usersCol.deleteOne({ id: userId });
    if (result.deletedCount === 0) return false;

    const authoredQuizzes = await this.quizzesCol
      .find({ authorId: userId }, { projection: { _id: 0, id: 1 } })
      .toArray();
    const authoredQuizIds = authoredQuizzes.map((q) => q.id);

    await Promise.all([
      this.quizzesCol.deleteMany({ authorId: userId }),
      authoredQuizIds.length > 0
        ? this.attemptsCol.deleteMany({
            $or: [{ userId }, { quizId: { $in: authoredQuizIds } }],
          })
        : this.attemptsCol.deleteMany({ userId }),
    ]);

    return true;
  }

  async getQuizzes(): Promise<StoredQuiz[]> {
    return this.quizzesCol
      .find({}, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async findQuizById(id: string): Promise<StoredQuiz | undefined> {
    if (typeof id !== 'string' || !id) return undefined;
    const doc = await this.quizzesCol.findOne({ id }, { projection: { _id: 0 } });
    return doc ?? undefined;
  }

  async createQuiz(quiz: StoredQuiz): Promise<StoredQuiz> {
    await this.quizzesCol.insertOne({ ...quiz });
    return quiz;
  }

  async updateQuiz(quiz: StoredQuiz): Promise<StoredQuiz> {
    await this.quizzesCol.replaceOne({ id: quiz.id }, { ...quiz });
    return quiz;
  }

  async deleteQuiz(id: string): Promise<boolean> {
    if (typeof id !== 'string' || !id) return false;
    const result = await this.quizzesCol.deleteOne({ id });
    if (result.deletedCount > 0) {
      await this.attemptsCol.deleteMany({ quizId: id });
      return true;
    }
    return false;
  }

  async getAttempts(): Promise<QuizAttempt[]> {
    return this.attemptsCol
      .find({}, { projection: { _id: 0 } })
      .sort({ completedAt: -1 })
      .toArray();
  }

  async findAttemptById(id: string): Promise<QuizAttempt | undefined> {
    if (typeof id !== 'string' || !id) return undefined;
    const doc = await this.attemptsCol.findOne({ id }, { projection: { _id: 0 } });
    return doc ?? undefined;
  }

  async addAttempt(attempt: QuizAttempt): Promise<QuizAttempt> {
    await this.attemptsCol.insertOne({ ...attempt });
    return attempt;
  }
}
