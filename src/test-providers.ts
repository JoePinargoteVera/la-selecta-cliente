import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter } from '@angular/router';

@Component({
  template: '',
})
class TestRouteStub {}

export default [
  provideRouter([{ path: '**', component: TestRouteStub }]),
  provideHttpClient(),
  provideHttpClientTesting(),
];
