const { GraphQLError } = require('graphql');
const db = require('../../db/database');

const resolvers = {
  Query: {
    authors: (_, { limit, offset }) => {
      let query = 'SELECT * FROM authors';
      const params = [];
      if (limit !== undefined) {
        query += ' LIMIT ?';
        params.push(limit);
      }
      if (offset !== undefined) {
        query += ' OFFSET ?';
        params.push(offset);
      }
      return db.prepare(query).all(...params);
    },
    author: (_, { id }) => {
      return db.prepare('SELECT * FROM authors WHERE id = ?').get(id) || null;
    },
    books: (_, { authorId, limit, offset }) => {
      let query = 'SELECT * FROM books';
      const params = [];
      if (authorId) {
        query += ' WHERE author_id = ?';
        params.push(authorId);
      }
      if (limit !== undefined) {
        query += ' LIMIT ?';
        params.push(limit);
      }
      if (offset !== undefined) {
        query += ' OFFSET ?';
        params.push(offset);
      }
      return db.prepare(query).all(...params);
    },
    book: (_, { id }) => {
      return db.prepare('SELECT * FROM books WHERE id = ?').get(id) || null;
    },
    loans: (_, { returned }) => {
      if (returned === true) {
        return db.prepare('SELECT * FROM loans WHERE returned_at IS NOT NULL').all();
      } else if (returned === false) {
        return db.prepare('SELECT * FROM loans WHERE returned_at IS NULL').all();
      }
      return db.prepare('SELECT * FROM loans').all();
    },
    loan: (_, { id }) => {
      return db.prepare('SELECT * FROM loans WHERE id = ?').get(id) || null;
    }
  },
  Mutation: {
    createAuthor: (_, { name, bio }) => {
      const stmt = db.prepare('INSERT INTO authors (name, bio) VALUES (?, ?)');
      const info = stmt.run(name, bio || null);
      return db.prepare('SELECT * FROM authors WHERE id = ?').get(info.lastInsertRowid);
    },
    updateAuthor: (_, { id, name, bio }) => {
      const author = db.prepare('SELECT * FROM authors WHERE id = ?').get(id);
      if (!author) return null;
      
      const newName = name !== undefined ? name : author.name;
      const newBio = bio !== undefined ? bio : author.bio;
      
      db.prepare('UPDATE authors SET name = ?, bio = ? WHERE id = ?').run(newName, newBio, id);
      return db.prepare('SELECT * FROM authors WHERE id = ?').get(id);
    },
    deleteAuthor: (_, { id }) => {
      const author = db.prepare('SELECT * FROM authors WHERE id = ?').get(id);
      if (!author) return false;
      db.prepare('DELETE FROM authors WHERE id = ?').run(id);
      return true;
    },
    createBook: (_, { title, year, authorId }) => {
      const author = db.prepare('SELECT * FROM authors WHERE id = ?').get(authorId);
      if (!author) {
        throw new GraphQLError(`Author with id ${authorId} does not exist`);
      }
      const stmt = db.prepare('INSERT INTO books (title, year, author_id) VALUES (?, ?, ?)');
      const info = stmt.run(title, year || null, authorId);
      return db.prepare('SELECT * FROM books WHERE id = ?').get(info.lastInsertRowid);
    },
    updateBook: (_, { id, title, year, authorId }) => {
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
      if (!book) return null;
      
      const newTitle = title !== undefined ? title : book.title;
      const newYear = year !== undefined ? year : book.year;
      const newAuthorId = authorId !== undefined ? authorId : book.author_id;
      
      if (authorId !== undefined) {
        const author = db.prepare('SELECT * FROM authors WHERE id = ?').get(authorId);
        if (!author) {
          throw new GraphQLError(`Author with id ${authorId} does not exist`);
        }
      }
      
      db.prepare('UPDATE books SET title = ?, year = ?, author_id = ? WHERE id = ?').run(newTitle, newYear, newAuthorId, id);
      return db.prepare('SELECT * FROM books WHERE id = ?').get(id);
    },
    deleteBook: (_, { id }) => {
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
      if (!book) return false;
      db.prepare('DELETE FROM books WHERE id = ?').run(id);
      return true;
    },
    checkoutBook: (_, { bookId, borrowerName }) => {
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(bookId);
      if (!book) {
        throw new GraphQLError(`Book with id ${bookId} does not exist`);
      }
      const activeLoan = db.prepare('SELECT * FROM loans WHERE book_id = ? AND returned_at IS NULL').get(bookId);
      if (activeLoan) {
        throw new GraphQLError(`Book with id ${bookId} is already on active loan`);
      }
      const loanedAt = new Date().toISOString();
      const stmt = db.prepare('INSERT INTO loans (book_id, borrower_name, loaned_at) VALUES (?, ?, ?)');
      const info = stmt.run(bookId, borrowerName, loanedAt);
      return db.prepare('SELECT * FROM loans WHERE id = ?').get(info.lastInsertRowid);
    },
    returnBook: (_, { loanId }) => {
      const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(loanId);
      if (!loan) {
        throw new GraphQLError(`Loan with id ${loanId} does not exist`);
      }
      if (loan.returned_at) {
        throw new GraphQLError(`Loan with id ${loanId} is already returned`);
      }
      const returnedAt = new Date().toISOString();
      db.prepare('UPDATE loans SET returned_at = ? WHERE id = ?').run(returnedAt, loanId);
      return db.prepare('SELECT * FROM loans WHERE id = ?').get(loanId);
    }
  },
  Author: {
    books: (parent) => {
      return db.prepare('SELECT * FROM books WHERE author_id = ?').all(parent.id);
    }
  },
  Book: {
    author: (parent) => {
      return db.prepare('SELECT * FROM authors WHERE id = ?').get(parent.author_id);
    },
    activeLoans: (parent) => {
      return db.prepare('SELECT * FROM loans WHERE book_id = ? AND returned_at IS NULL').all(parent.id);
    }
  },
  Loan: {
    book: (parent) => {
      return db.prepare('SELECT * FROM books WHERE id = ?').get(parent.book_id);
    },
    borrowerName: (parent) => parent.borrower_name,
    loanedAt: (parent) => parent.loaned_at,
    returnedAt: (parent) => parent.returned_at
  }
};

module.exports = resolvers;
