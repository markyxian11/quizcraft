import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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

interface LegacyJsonSchema {
  users?: StoredUser[];
  quizzes?: StoredQuiz[];
  attempts?: QuizAttempt[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SQLITE_DB_PATH = path.join(DATA_DIR, 'quizcraft.db');
const LEGACY_JSON_PATH = path.join(DATA_DIR, 'quizcraft.json');

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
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
          prompt:
            'What is the key reliability advantage of TCP compared to UDP?',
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
          prompt:
            'In the CIA Triad of Information Security, what does "Integrity" guarantee?',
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
          prompt:
            'What does the Principle of Least Privilege require when configuring IT roles?',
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
          prompt:
            'In ACID transactions, what does "Atomicity" ensure?',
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
          prompt:
            'When is adding a B-Tree index to a database column most beneficial?',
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
          prompt:
            'What empirical method did Francis Bacon champion in Novum Organum (1620)?',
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

export class QuizCraftStore {
  private db: DatabaseSync;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    this.db = new DatabaseSync(SQLITE_DB_PATH);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.createSchema();
    this.initializeAndMigrate();
  }

  private createSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        role TEXT NOT NULL,
        created_at TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS quizzes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        subject TEXT NOT NULL,
        author_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_role TEXT NOT NULL,
        time_limit_minutes INTEGER NOT NULL,
        published INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS questions (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        prompt TEXT NOT NULL,
        options_json TEXT NOT NULL,
        correct_index INTEGER NOT NULL,
        points INTEGER NOT NULL,
        explanation TEXT NOT NULL,
        FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS attempts (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        quiz_title TEXT NOT NULL,
        subject TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        user_role TEXT NOT NULL,
        score INTEGER NOT NULL,
        max_score INTEGER NOT NULL,
        percentage INTEGER NOT NULL,
        correct_count INTEGER NOT NULL,
        total_questions INTEGER NOT NULL,
        time_taken_seconds INTEGER NOT NULL,
        completed_at TEXT NOT NULL,
        answers_json TEXT NOT NULL,
        results_json TEXT NOT NULL,
        FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_questions_quiz ON questions(quiz_id, sort_order);
      CREATE INDEX IF NOT EXISTS idx_attempts_quiz ON attempts(quiz_id);
      CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id);
    `);
  }

  private initializeAndMigrate(): void {
    const seed = buildSeedData();

    // If migrating from previous JSON file on first SQLite boot, load legacy records too
    let legacy: LegacyJsonSchema | null = null;
    if (fs.existsSync(LEGACY_JSON_PATH)) {
      try {
        legacy = JSON.parse(fs.readFileSync(LEGACY_JSON_PATH, 'utf-8')) as LegacyJsonSchema;
      } catch {
        legacy = null;
      }
    }

    const userCountRow = this.db.prepare('SELECT COUNT(*) AS count FROM users').get() as {
      count: number;
    };

    const insertUser = this.db.prepare(`
      INSERT OR IGNORE INTO users (id, name, email, role, created_at, password_hash, password_salt)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const insertQuiz = this.db.prepare(`
      INSERT OR IGNORE INTO quizzes (
        id, title, description, subject, author_id, author_name, author_role,
        time_limit_minutes, published, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertQuestion = this.db.prepare(`
      INSERT OR IGNORE INTO questions (
        id, quiz_id, sort_order, prompt, options_json, correct_index, points, explanation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertAttempt = this.db.prepare(`
      INSERT OR IGNORE INTO attempts (
        id, quiz_id, quiz_title, subject, user_id, user_name, user_role,
        score, max_score, percentage, correct_count, total_questions,
        time_taken_seconds, completed_at, answers_json, results_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.db.exec('BEGIN');
    try {
      if (userCountRow.count === 0 && legacy) {
        for (const u of legacy.users ?? []) {
          insertUser.run(
            u.id,
            u.name,
            u.email.toLowerCase(),
            u.role,
            u.createdAt,
            u.passwordHash,
            u.passwordSalt
          );
        }
        for (const q of legacy.quizzes ?? []) {
          insertQuiz.run(
            q.id,
            q.title,
            q.description,
            q.subject,
            q.authorId,
            q.authorName,
            q.authorRole,
            q.timeLimitMinutes,
            q.published ? 1 : 0,
            q.createdAt,
            q.updatedAt
          );
          q.questions.forEach((question, idx) => {
            insertQuestion.run(
              question.id,
              q.id,
              idx,
              question.prompt,
              JSON.stringify(question.options),
              question.correctIndex,
              question.points,
              question.explanation ?? ''
            );
          });
        }
        for (const a of legacy.attempts ?? []) {
          insertAttempt.run(
            a.id,
            a.quizId,
            a.quizTitle,
            a.subject,
            a.userId,
            a.userName,
            a.userRole,
            a.score,
            a.maxScore,
            a.percentage,
            a.correctCount,
            a.totalQuestions,
            a.timeTakenSeconds,
            a.completedAt,
            JSON.stringify(a.answers ?? []),
            JSON.stringify(a.results ?? [])
          );
        }
      }

      // Ensure baseline seed users, quizzes (including IT subjects), and attempts exist
      for (const u of seed.users) {
        insertUser.run(
          u.id,
          u.name,
          u.email.toLowerCase(),
          u.role,
          u.createdAt,
          u.passwordHash,
          u.passwordSalt
        );
      }

      for (const q of seed.quizzes) {
        const existingQuiz = this.db
          .prepare('SELECT id FROM quizzes WHERE id = ?')
          .get(q.id);
        if (!existingQuiz) {
          insertQuiz.run(
            q.id,
            q.title,
            q.description,
            q.subject,
            q.authorId,
            q.authorName,
            q.authorRole,
            q.timeLimitMinutes,
            q.published ? 1 : 0,
            q.createdAt,
            q.updatedAt
          );
          q.questions.forEach((question, idx) => {
            insertQuestion.run(
              question.id,
              q.id,
              idx,
              question.prompt,
              JSON.stringify(question.options),
              question.correctIndex,
              question.points,
              question.explanation
            );
          });
        }
      }

      for (const a of seed.attempts) {
        insertAttempt.run(
          a.id,
          a.quizId,
          a.quizTitle,
          a.subject,
          a.userId,
          a.userName,
          a.userRole,
          a.score,
          a.maxScore,
          a.percentage,
          a.correctCount,
          a.totalQuestions,
          a.timeTakenSeconds,
          a.completedAt,
          JSON.stringify(a.answers),
          JSON.stringify(a.results ?? [])
        );
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private mapUserRow(row: Record<string, unknown>): StoredUser {
    return {
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
      role: row.role === 'teacher' ? 'teacher' : 'student',
      createdAt: String(row.created_at),
      passwordHash: String(row.password_hash),
      passwordSalt: String(row.password_salt),
    };
  }

  private mapQuizRow(
    row: Record<string, unknown>,
    questions: StoredQuestion[]
  ): StoredQuiz {
    return {
      id: String(row.id),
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
      questions,
    };
  }

  private mapQuestionRow(row: Record<string, unknown>): StoredQuestion {
    return {
      id: String(row.id),
      prompt: String(row.prompt),
      options: JSON.parse(String(row.options_json)) as string[],
      correctIndex: Number(row.correct_index),
      points: Number(row.points),
      explanation: String(row.explanation ?? ''),
    };
  }

  private mapAttemptRow(row: Record<string, unknown>): QuizAttempt {
    return {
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
    };
  }

  getUsers(): StoredUser[] {
    const rows = this.db.prepare('SELECT * FROM users ORDER BY created_at ASC').all() as Record<
      string,
      unknown
    >[];
    return rows.map((r) => this.mapUserRow(r));
  }

  findUserByEmail(email: string): StoredUser | undefined {
    const normalized = email.trim().toLowerCase();
    const row = this.db
      .prepare('SELECT * FROM users WHERE lower(email) = ?')
      .get(normalized) as Record<string, unknown> | undefined;
    return row ? this.mapUserRow(row) : undefined;
  }

  findUserById(id: string): StoredUser | undefined {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapUserRow(row) : undefined;
  }

  createUser(input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): StoredUser {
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

    this.db
      .prepare(
        `INSERT INTO users (id, name, email, role, created_at, password_hash, password_salt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        user.id,
        user.name,
        user.email,
        user.role,
        user.createdAt,
        user.passwordHash,
        user.passwordSalt
      );

    return user;
  }

  getQuizzes(): StoredQuiz[] {
    const quizRows = this.db
      .prepare('SELECT * FROM quizzes ORDER BY created_at DESC')
      .all() as Record<string, unknown>[];
    const questionRows = this.db
      .prepare('SELECT * FROM questions ORDER BY sort_order ASC')
      .all() as Record<string, unknown>[];

    const questionsByQuiz = new Map<string, StoredQuestion[]>();
    for (const qRow of questionRows) {
      const qId = String(qRow.quiz_id);
      const list = questionsByQuiz.get(qId) ?? [];
      list.push(this.mapQuestionRow(qRow));
      questionsByQuiz.set(qId, list);
    }

    return quizRows.map((row) =>
      this.mapQuizRow(row, questionsByQuiz.get(String(row.id)) ?? [])
    );
  }

  findQuizById(id: string): StoredQuiz | undefined {
    const row = this.db.prepare('SELECT * FROM quizzes WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return undefined;

    const questionRows = this.db
      .prepare('SELECT * FROM questions WHERE quiz_id = ? ORDER BY sort_order ASC')
      .all(id) as Record<string, unknown>[];

    return this.mapQuizRow(
      row,
      questionRows.map((q) => this.mapQuestionRow(q))
    );
  }

  createQuiz(quiz: StoredQuiz): StoredQuiz {
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `INSERT INTO quizzes (
            id, title, description, subject, author_id, author_name, author_role,
            time_limit_minutes, published, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          quiz.id,
          quiz.title,
          quiz.description,
          quiz.subject,
          quiz.authorId,
          quiz.authorName,
          quiz.authorRole,
          quiz.timeLimitMinutes,
          quiz.published ? 1 : 0,
          quiz.createdAt,
          quiz.updatedAt
        );

      const insertQ = this.db.prepare(
        `INSERT INTO questions (
          id, quiz_id, sort_order, prompt, options_json, correct_index, points, explanation
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      quiz.questions.forEach((q, idx) => {
        insertQ.run(
          q.id,
          quiz.id,
          idx,
          q.prompt,
          JSON.stringify(q.options),
          q.correctIndex,
          q.points,
          q.explanation
        );
      });

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return quiz;
  }

  updateQuiz(quiz: StoredQuiz): StoredQuiz {
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `UPDATE quizzes
           SET title = ?, description = ?, subject = ?, time_limit_minutes = ?,
               published = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          quiz.title,
          quiz.description,
          quiz.subject,
          quiz.timeLimitMinutes,
          quiz.published ? 1 : 0,
          quiz.updatedAt,
          quiz.id
        );

      this.db.prepare('DELETE FROM questions WHERE quiz_id = ?').run(quiz.id);

      const insertQ = this.db.prepare(
        `INSERT INTO questions (
          id, quiz_id, sort_order, prompt, options_json, correct_index, points, explanation
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      quiz.questions.forEach((q, idx) => {
        insertQ.run(
          q.id,
          quiz.id,
          idx,
          q.prompt,
          JSON.stringify(q.options),
          q.correctIndex,
          q.points,
          q.explanation
        );
      });

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return quiz;
  }

  deleteQuiz(id: string): boolean {
    const result = this.db.prepare('DELETE FROM quizzes WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  getAttempts(): QuizAttempt[] {
    const rows = this.db
      .prepare('SELECT * FROM attempts ORDER BY completed_at DESC')
      .all() as Record<string, unknown>[];
    return rows.map((r) => this.mapAttemptRow(r));
  }

  findAttemptById(id: string): QuizAttempt | undefined {
    const row = this.db.prepare('SELECT * FROM attempts WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapAttemptRow(row) : undefined;
  }

  addAttempt(attempt: QuizAttempt): QuizAttempt {
    this.db
      .prepare(
        `INSERT INTO attempts (
          id, quiz_id, quiz_title, subject, user_id, user_name, user_role,
          score, max_score, percentage, correct_count, total_questions,
          time_taken_seconds, completed_at, answers_json, results_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        attempt.id,
        attempt.quizId,
        attempt.quizTitle,
        attempt.subject,
        attempt.userId,
        attempt.userName,
        attempt.userRole,
        attempt.score,
        attempt.maxScore,
        attempt.percentage,
        attempt.correctCount,
        attempt.totalQuestions,
        attempt.timeTakenSeconds,
        attempt.completedAt,
        JSON.stringify(attempt.answers),
        JSON.stringify(attempt.results ?? [])
      );
    return attempt;
  }
}
